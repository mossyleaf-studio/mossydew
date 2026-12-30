import { describe, expect, it } from 'vitest';
import titles from '../../../../tests/Support/title-order.json';
import { compareTasks, sortByRank, sortTasks } from './compareTasks.ts';
import type { Task } from './task.ts';

const task = (overrides: Partial<Task> & Pick<Task, 'id'>) => ({
    done: false,
    quadrant: null,
    rank: 0,
    dueOn: null,
    plannedOn: null,
    title: 'Task',
    createdAt: '2026-10-01T10:00:00+00:00',
    ...overrides,
} satisfies Partial<Task>);

describe('compareTasks', () => {
    it('puts open tasks before done ones', () => {
        expect(sortTasks([task({ id: 'b', done: true }), task({ id: 'a' })]).map((t) => t.id)).toEqual(['a', 'b']);
    });

    it('orders by quadrant: pounce, stalk, swat away, nap on it, unsorted', () => {
        const tasks = [
            task({ id: 'unsorted' }),
            task({ id: 'eliminate', quadrant: 'eliminate' }),
            task({ id: 'delegate', quadrant: 'delegate' }),
            task({ id: 'schedule', quadrant: 'schedule' }),
            task({ id: 'do_first', quadrant: 'do_first' }),
        ];
        expect(sortTasks(tasks).map((t) => t.id)).toEqual(['do_first', 'schedule', 'delegate', 'eliminate', 'unsorted']);
    });

    it('then by deadline with tasks without one last', () => {
        const tasks = [task({ id: 'none' }), task({ id: 'late', dueOn: '2026-10-09' }), task({ id: 'soon', dueOn: '2026-10-07' })];
        expect(sortTasks(tasks).map((t) => t.id)).toEqual(['soon', 'late', 'none']);
    });

    it('then by planned day, none last, which also splits equal deadlines', () => {
        const tasks = [task({ id: 'none', title: 'a' }), task({ id: 'late', plannedOn: '2026-10-09' }), task({ id: 'soon', plannedOn: '2026-10-07' })];
        expect(sortTasks(tasks).map((t) => t.id)).toEqual(['soon', 'late', 'none']);
        const due = [task({ id: 'b', dueOn: '2026-10-09', title: 'a' }), task({ id: 'a', dueOn: '2026-10-09', plannedOn: '2026-10-07', title: 'b' })];
        expect(sortTasks(due).map((t) => t.id)).toEqual(['a', 'b']);
    });

    it('then by title, in the order the server gives', () => {
        const tasks = [...titles].reverse().map((title, index) => task({ id: String(index), title }));
        expect(sortTasks(tasks).map((t) => t.title)).toEqual(titles);
    });

    it('sorts the matrix by rank, then as a list', () => {
        const tasks = [task({ id: 'c', rank: 1, title: 'a' }), task({ id: 'b', title: 'b' }), task({ id: 'a', title: 'c' })];
        expect(sortByRank(tasks).map((t) => t.id)).toEqual(['b', 'a', 'c']);
    });

    it('then by id when only the id differs', () => {
        expect(sortTasks([task({ id: 'b' }), task({ id: 'a' })]).map((t) => t.id)).toEqual(['a', 'b']);
    });

    it('is a consistent comparator', () => {
        const a = task({ id: 'a', quadrant: 'do_first' });
        const b = task({ id: 'b' });
        expect(Math.sign(compareTasks(a, b))).toBe(-Math.sign(compareTasks(b, a)));
    });
});
