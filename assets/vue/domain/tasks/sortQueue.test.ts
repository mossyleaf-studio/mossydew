import { afterEach, describe, expect, it } from 'vitest';
import { pendingDeletes } from '../../infrastructure/pendingDeletes.ts';
import { putBack, sortQueue } from './sortQueue.ts';
import type { Task } from './task.ts';

const task = (overrides: Partial<Task> & Pick<Task, 'id'>) => ({
    done: false,
    parentId: null,
    plannedOn: null,
    quadrant: null,
    rank: 0,
    title: 'Task',
    dueOn: null,
    createdAt: '2026-10-01T10:00:00+00:00',
    ...overrides,
} satisfies Partial<Task>);

describe('sortQueue', () => {
    afterEach(() => pendingDeletes.clear());

    it('keeps open, top-level, unplanned tasks in the inbox order', () => {
        const tasks = [
            task({ id: 'c' }),
            task({ id: 'planned', plannedOn: '2026-10-07' }),
            task({ id: 'done', done: true }),
            task({ id: 'sub', parentId: 'c' }),
            task({ id: 'b', quadrant: 'schedule' }),
            task({ id: 'a', quadrant: 'do_first' }),
        ];

        expect(sortQueue(tasks).map((each) => each.id)).toEqual(['a', 'b', 'c']);
    });

    it('keeps the given ids in order and drops the ones that are gone or already sorted', () => {
        const tasks = [
            task({ id: 'a' }),
            task({ id: 'b' }),
            task({ id: 'c', done: true }),
            task({ id: 'd', plannedOn: '2026-10-07' }),
            task({ id: 'e', parentId: 'a' }),
        ];

        expect(sortQueue(tasks, ['b', 'missing', 'c', 'd', 'e', 'a']).map((each) => each.id)).toEqual(['b', 'a']);
    });

    it('leaves out a task whose deletion is pending, also from given ids', () => {
        pendingDeletes.add('b');
        const tasks = [task({ id: 'a' }), task({ id: 'b' })];

        expect(sortQueue(tasks).map((each) => each.id)).toEqual(['a']);
        expect(sortQueue(tasks, ['b', 'a']).map((each) => each.id)).toEqual(['a']);
    });
});

describe('putBack', () => {
    const queue = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => task({ id }));
    const ids = (result: { queue: { id: string }[] }) => result.queue.map((each) => each.id);

    it('puts a deleted task back as the current card', () => {
        const result = putBack(queue, 3, 'c');

        expect(ids(result)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
        expect(result.position).toBe(2);
    });

    it('puts it back before the current card after moving further', () => {
        const result = putBack(queue, 5, 'b');

        expect(ids(result)).toEqual(['a', 'c', 'd', 'e', 'b', 'f']);
        expect(result.position).toBe(4);
    });

    it('leaves an unknown or upcoming id alone', () => {
        expect(putBack(queue, 3, 'x')).toEqual({ queue, position: 3 });
        expect(putBack(queue, 3, 'd')).toEqual({ queue, position: 3 });
    });
});
