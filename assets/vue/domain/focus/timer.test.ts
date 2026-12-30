import { describe, expect, it } from 'vitest';
import { STALE_AFTER, isOver, isStale, justEnded, minutesLeft, parse, remaining, resumable, start } from './timer.ts';

const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 6, 14, 30);
const timer = start('t1', 5, NOW);

describe('timer', () => {
    it('is kept as an end timestamp', () => {
        expect(timer).toEqual({ taskId: 't1', minutes: 5, endsAt: NOW + 5 * MIN });
    });

    it('counts down to zero and never below', () => {
        expect([remaining(timer, NOW), remaining(timer, NOW + 3 * MIN), remaining(timer, NOW + 9 * MIN)]).toEqual([5 * MIN, 2 * MIN, 0]);
    });

    it('is over at and after its end', () => {
        expect([isOver(timer, timer.endsAt - 1), isOver(timer, timer.endsAt), isOver(timer, timer.endsAt + MIN)]).toEqual([false, true, true]);
    });

    it('goes stale an hour after its end', () => {
        expect(STALE_AFTER).toBe(60 * MIN);
        expect([isStale(timer, timer.endsAt + 60 * MIN), isStale(timer, timer.endsAt + 60 * MIN + 1)]).toEqual([false, true]);
    });

    it('drips only when the end falls inside a live tick', () => {
        const end = timer.endsAt;
        expect(justEnded(timer, end - 1000, end)).toBe(true);
        expect(justEnded(timer, end, end + 1000)).toBe(false);
        expect(justEnded(timer, end - 10_000, end + 1000)).toBe(false);
        expect(justEnded(timer, end - 2000, end - 1000)).toBe(false);
    });
});

describe('parse', () => {
    it.each([
        [null],
        [''],
        ['{'],
        ['[]'],
        ['{"taskId":1,"minutes":5,"endsAt":1}'],
        [JSON.stringify({ taskId: 't1', minutes: 7, endsAt: NOW + MIN })],
        [JSON.stringify({ taskId: 't1', minutes: 5, endsAt: 'soon' })],
        ['{"taskId":"t1","minutes":5,"endsAt":null}'],
        [JSON.stringify({ taskId: 't1', minutes: 5, endsAt: NOW + 30 * MIN })],
    ])('refuses %s', (raw) => {
        expect(parse(raw, NOW)).toBeNull();
    });

    it.each([30, 60, 120, 240])('keeps a stored %i-minute timer', (minutes) => {
        const stored = start('t1', minutes, NOW);
        expect(parse(JSON.stringify(stored), NOW)).toEqual(stored);
    });

    it('returns a valid timer', () => {
        const fifteen = start('t1', 15, NOW);
        expect(parse(JSON.stringify(fifteen), NOW)).toEqual(fifteen);
    });
});

describe('resumable', () => {
    it('restores a snapshot that has not ended when no timer runs', () => {
        expect(resumable(timer, null, NOW + 2 * MIN)).toBe(true);
    });

    it('never restores an ended snapshot', () => {
        expect([resumable(timer, null, timer.endsAt), resumable(timer, null, timer.endsAt + 1)]).toEqual([false, false]);
    });

    it('keeps a timer that runs meanwhile, on another task or this one', () => {
        expect([resumable(timer, start('t2', 15, NOW + MIN), NOW + MIN), resumable(timer, timer, NOW + MIN)]).toEqual([false, false]);
    });

    it('does nothing without a snapshot', () => {
        expect(resumable(null, null, NOW)).toBe(false);
    });
});

describe('minutesLeft', () => {
    it('is 0 under a minute, then whole minutes rounded up', () => {
        const left = (before: number) => minutesLeft(timer, timer.endsAt - before);
        expect([left(59_999), left(MIN), left(4 * MIN + 1000), left(4 * MIN), minutesLeft(timer, timer.endsAt + MIN)]).toEqual([0, 1, 5, 4, 0]);
    });
});
