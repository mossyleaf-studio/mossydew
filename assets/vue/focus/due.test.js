import { describe, expect, it } from 'vitest';
import { dueWords } from './due.js';

describe('dueWords', () => {
    it.each([
        [null, null],
        ['2026-12-07', { key: 'today', count: 0, format: null }],
        ['2026-12-08', { key: 'tomorrow', count: 1, format: null }],
        ['2026-12-11', { key: 'soon', count: 4, format: 'weekday' }],
        ['2026-12-14', { key: 'soon', count: 7, format: 'short' }],
        ['2026-12-06', { key: 'past', count: -1, format: 'weekday' }],
        ['2026-11-30', { key: 'past', count: -7, format: 'short' }],
    ])('words %s', (dueOn, expected) => {
        expect(dueWords(dueOn, '2026-12-07')).toEqual(expected);
    });
});
