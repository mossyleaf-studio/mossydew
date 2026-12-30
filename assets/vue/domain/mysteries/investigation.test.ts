import { describe, expect, it } from 'vitest';
import { sceneKind, suspectsOf } from './investigation.ts';

describe('investigation', () => {
    it('suspects everyone but the victim', () => {
        expect(suspectsOf({ people: ['Ada', 'Bob', 'Cleo'], victim: 1 })).toEqual([{ person: 0, name: 'Ada' }, { person: 2, name: 'Cleo' }]);
    });

    it('finds the kind of room the victim was in', () => {
        const scene = { victim: 1, rooms: [0, 0, 1, 1], kinds: ['kitchen', 'study'] };

        expect(sceneKind({ ...scene, solution: [0, 2] })).toBe('study');
        expect(sceneKind({ ...scene, solution: [] })).toBeUndefined();
    });
});
