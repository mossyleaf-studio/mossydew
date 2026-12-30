import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isOverdue } from '../domain/tasks/days.ts';

async function open(session: object | null, instant: string) {
    vi.resetModules();
    vi.setSystemTime(new Date(instant));
    Object.assign(globalThis, { document: { createElement: () => ({}), getElementById: () => ({ textContent: JSON.stringify(session && { settings: session }) }) } });

    return (await import('./useDates.ts')).useDates();
}

const task = (dueOn: string) => ({ done: false, dueOn });

describe('useDates', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubEnv('TZ', 'UTC');
        vi.stubGlobal('window', globalThis);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    it('takes today from the session zone when it is ahead of the device', async () => {
        const dates = await open({ timezone: 'Asia/Tokyo' }, '2026-12-26T20:00:00Z');

        expect(dates.today.value).toBe('2026-12-27');
        expect(dates.relative('2026-12-27')).toBe('today');
        expect(isOverdue(task('2026-12-26'), dates.today.value)).toBe(true);
        expect(isOverdue(task('2026-12-27'), dates.today.value)).toBe(false);
    });

    it.each([
        ['America/New_York', '2026-12-27T02:00:00Z', '2026-12-26'],
        ['Pacific/Kiritimati', '2026-12-31T12:00:00Z', '2027-01-01'],
    ])('takes today from %s', async (timezone, instant, day) => {
        const dates = await open({ timezone }, instant);

        expect(dates.today.value).toBe(day);
    });

    it('moves to the next day after midnight in the session zone', async () => {
        const dates = await open({ timezone: 'Asia/Tokyo' }, '2026-12-26T14:59:30Z');
        expect(dates.relative('2026-12-27')).toBe('tomorrow');

        vi.advanceTimersByTime(60_000);

        expect(dates.relative('2026-12-27')).toBe('today');
    });

    it('follows a zone chosen afterwards, days and clock times', async () => {
        const dates = await open({ timezone: 'America/New_York' }, '2026-12-26T20:00:00Z');
        const { settings } = await import('./useSettings.ts');
        const before = dates.time(new Date());

        settings.timezone = 'Asia/Tokyo';

        expect(dates.today.value).toBe('2026-12-27');
        expect(dates.time(new Date())).not.toBe(before);
    });

    it.each([
        ['no zone', {}],
        ['a zone the browser does not know', { timezone: 'Mars/Olympus_Mons' }],
        ['no session', null],
    ])('uses the device day with %s', async (_, session) => {
        const dates = await open(session, '2026-12-26T23:30:00Z');

        expect(dates.today.value).toBe('2026-12-26');
        expect(dates.time(new Date())).toMatch(/30/);
    });

    it.each([
        ['Asia/Tokyo', '2026-12-26T23:00:00+00:00', '2026-12-27'],
        ['America/New_York', '2026-12-27T02:00:00+00:00', '2026-12-26'],
    ])('gives the day of a timestamp in %s', async (timezone, timestamp, day) => {
        const dates = await open({ timezone }, '2026-12-28T12:00:00Z');

        expect(dates.dayOf(timestamp)).toBe(day);
    });

    it('formats timestamps in the zone chosen afterwards', async () => {
        const dates = await open({ timezone: 'America/New_York' }, '2026-12-28T12:00:00Z');
        const { settings } = await import('./useSettings.ts');
        const timestamp = '2026-12-26T23:00:00+00:00';
        expect(dates.date(timestamp)).toMatch(/26/);
        expect(dates.dateTime(timestamp)).toMatch(/26.*18:00/);

        settings.timezone = 'Asia/Tokyo';

        expect(dates.dayOf(timestamp)).toBe('2026-12-27');
        expect(dates.date(timestamp)).toMatch(/27/);
        expect(dates.dateTime(timestamp)).toMatch(/27.*08:00/);
    });
});
