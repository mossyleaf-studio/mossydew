import { describe, expect, it } from 'vitest';
import { reasonWords, shownEntry, swapTo } from './nextUp.js';

const entry = (id) => ({ task: { id }, reason: 'unsorted', dueOn: null });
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
});

describe('reasonWords', () => {
    const t = (key, params) => `${key}${params ? JSON.stringify(params) : ''}`;

    it('names the reason', () => {
        expect(reasonWords({ task: {}, reason: 'do_first' }, '2026-12-07', t, {})).toBe('today.next.reason.do_first');
    });

    it('reads a deadline in plain words', () => {
        expect(reasonWords({ task: {}, reason: 'due', dueOn: '2026-12-07' }, '2026-12-07', t, {})).toMatch(/^focus\.due\.today/);
    });

    it('a small task names its duration', () => {
        expect(reasonWords({ task: { estimateMinutes: null }, reason: 'small' }, '2026-12-07', t, {})).toBe('today.next.reason.smallStep');
    });
});
