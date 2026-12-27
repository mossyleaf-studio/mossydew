import { describe, expect, it } from 'vitest';
import { entryFor, pickedOn, reasonWords, runningTask, shownEntry, swapTo, type DateWords } from './nextUp.ts';

const entry = (id: string) => ({ task: { id }, reason: 'unsorted', dueOn: null });
const step = (id: string, parentId: string) => ({ task: { id, parentId }, reason: 'unsorted', dueOn: null });
const next = [entry('a'), entry('b'), entry('c')];

describe('shownEntry', () => {
    it('starts with the first suggestion', () => {
        expect(shownEntry(next, null)).toBe(next[0]);
    });

    it('keeps the shown task while it is still suggested', () => {
        expect(shownEntry(next, 'b')).toBe(next[1]);
    });

    it('falls back to the first suggestion when the shown task is gone', () => {
        expect(shownEntry(next, 'gone')).toBe(next[0]);
    });

    it('shows nothing without suggestions', () => {
        expect(shownEntry([], 'a')).toBeNull();
    });
});

describe('swapTo', () => {
    it('moves to the next suggestion and wraps after the last', () => {
        expect(swapTo(next, 'a')).toBe('b');
        expect(swapTo(next, 'c')).toBe('a');
    });

    it('cycles only the first five suggestions', () => {
        const seven = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(entry);
        expect(swapTo(seven, 'e')).toBe('a');
        expect(swapTo(seven, 'f')).toBe('a');
    });
});

describe('entryFor', () => {
    const list = [entry('a'), step('s1', 'p'), entry('c')];

    it('finds the suggestion of a row by its own id or by its step', () => {
        expect(entryFor(list, { id: 'a' })).toBe(list[0]);
        expect(entryFor(list, { id: 'p' })).toBe(list[1]);
    });

    it('has none for a step that is not suggested or an unknown row', () => {
        expect(entryFor(list, { id: 's2', parentId: 'p' })).toBeNull();
        expect(entryFor(list, { id: 'z' })).toBeNull();
    });
});

describe('pickedOn', () => {
    const stored = JSON.stringify({ date: '2026-12-07', id: 'a' });

    it('reads the pick back for the same day only', () => {
        expect(pickedOn(stored, '2026-12-07')).toBe('a');
        expect(pickedOn(stored, '2026-12-08')).toBeNull();
    });

    it('ignores a missing or broken value', () => {
        expect(pickedOn(null, '2026-12-07')).toBeNull();
        expect(pickedOn('nope', '2026-12-07')).toBeNull();
    });
});

describe('reasonWords', () => {
    const t = (key: string, params?: Record<string, unknown>) => `${key}${params ? JSON.stringify(params) : ''}`;

    it('names the reason', () => {
        expect(reasonWords({ task: {}, reason: 'do_first' }, '2026-12-07', t, {} as DateWords)).toBe('today.next.reason.do_first');
    });

    it('reads a deadline in plain words', () => {
        expect(reasonWords({ task: {}, reason: 'due', dueOn: '2026-12-07' }, '2026-12-07', t, {} as DateWords)).toMatch(/^focus\.due\.today/);
    });

    it('a past deadline reads like its row', () => {
        const dates = { weekday: () => 'Sunday', dayMonth: () => '6 Dec', short: () => 'Sun 6 Dec' };
        expect(reasonWords({ task: {}, reason: 'due', dueOn: '2026-12-06' }, '2026-12-07', t, dates)).toBe('tasks.wasDue.yesterday{"weekday":"Sunday","date":"6 Dec"}');
    });

    it('a small task names its duration', () => {
        expect(reasonWords({ task: { estimateMinutes: null }, reason: 'small' }, '2026-12-07', t, {} as DateWords)).toBe('today.next.reason.smallStep');
    });
});

describe('runningTask', () => {
    const view = { next: [{ task: { id: 's', done: false } }], today: [{ id: 't', done: false }], earlier: [{ id: 'e', done: false }], done: [{ id: 'd', done: true }] };

    it('finds the task in next, today, earlier and done', () => {
        expect(['s', 't', 'e', 'd'].map((id) => runningTask(view, id)?.id)).toEqual(['s', 't', 'e', 'd']);
        expect(runningTask(view, 'd')!.done).toBe(true);
    });

    it('is undefined when absent', () => {
        expect(runningTask(view, 'x')).toBeUndefined();
    });
});
