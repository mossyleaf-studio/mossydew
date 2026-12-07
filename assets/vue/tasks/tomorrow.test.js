import { describe, expect, it } from 'vitest';
import { tomorrowBlock, undoPlan } from './tomorrow.js';

describe('tomorrowBlock', () => {
    const parent = { id: 'p', parentId: null, done: false };
    const listed = [parent, { id: 's1', parentId: 'p', done: false }, { id: 's2', parentId: 'p', done: true }, { id: 'x', parentId: null, done: false }, { id: 's3', parentId: 'p', done: false }];

    it('moves the task with its open listed subtasks', () => {
        expect(tomorrowBlock(parent, listed).map((task) => task.id)).toEqual(['p', 's1', 's3']);
    });

    it('treats a lone task as its own block', () => {
        expect(tomorrowBlock({ id: 'x' }, listed)).toEqual([{ id: 'x' }]);
    });
});

describe('undoPlan', () => {
    it('goes back to the snapshot day, or to no day', () => {
        expect(undoPlan({ plannedOn: '2026-12-07' })).toEqual({ when: 'date', date: '2026-12-07' });
        expect(undoPlan({ plannedOn: null })).toEqual({ when: 'none', date: null });
    });
});
