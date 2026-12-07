import { describe, expect, it } from 'vitest';
import { shownEntry, swapTo } from './nextUp.js';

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
