import { describe, expect, it } from 'vitest';
import { deleteConsequence } from './deleteConsequence.ts';

const t = (key: string, { count }: { count: number }) => `${count} deleted too`;

describe('deleteConsequence', () => {
    it.each([
        [0, false, undefined],
        [undefined, false, undefined],
        [2, false, '2 deleted too'],
        [0, true, 'No more repeats'],
        [1, true, '1 deleted too · no more repeats'],
    ])('names what goes with %s subtasks, repeating %s', (subtasks, recurs, expected) => {
        expect(deleteConsequence(subtasks, recurs, t, subtasks ? 'no more repeats' : 'No more repeats')).toBe(expected);
    });
});
