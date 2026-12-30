import { afterEach, describe, expect, it } from 'vitest';
import { pendingDeletes } from './pendingDeletes.ts';
import { pickQueue, pickReason } from './todayPick.ts';
import type { Task } from './task.ts';

const DATE = '2026-12-07';

const task = (overrides: Partial<Task>) => ({
    id: '',
    done: false,
    parentId: null,
    projectId: null,
    plannedOn: null,
    quadrant: null,
    rank: 0,
    title: 'Task',
    plannedOn: null,
    dueOn: null,
    createdAt: '2026-10-01T10:00:00+00:00',
    ...overrides,
} satisfies Partial<Task>);

const ids = (tasks: { id: string }[]) => tasks.map((each) => each.id);

describe('pickQueue', () => {
    afterEach(() => pendingDeletes.clear());

    it('drops done tasks, subtasks, pending deletes and what Today already lists', () => {
        pendingDeletes.add('pending');
        const tasks = [
            task({ id: 'done', projectId: 'p', done: true }),
            task({ id: 'sub', projectId: 'p', parentId: 'x' }),
            task({ id: 'pending', projectId: 'p' }),
            task({ id: 'today', projectId: 'p', plannedOn: DATE }),
            task({ id: 'earlier', projectId: 'p', plannedOn: '2026-12-01' }),
            task({ id: 'dueToday', projectId: 'p', dueOn: DATE }),
            task({ id: 'overdue', projectId: 'p', dueOn: '2026-12-01' }),
            task({ id: 'inboxLater', plannedOn: '2026-12-09' }),
            task({ id: 'later', projectId: 'p', plannedOn: '2026-12-09' }),
            task({ id: 'free', projectId: 'p', dueOn: '2026-12-20' }),
        ];

        expect(ids(pickQueue(tasks, DATE)).sort()).toEqual(['free', 'later']);
    });

    it('puts the top inbox task first, then project tasks in M3 order, then the rest of the inbox', () => {
        const tasks = [
            task({ id: 'a', quadrant: 'do_first' }),
            task({ id: 'b' }),
            task({ id: 'p1', projectId: 'p', quadrant: 'schedule' }),
            task({ id: 'p2', projectId: 'p', quadrant: 'do_first' }),
        ];

        expect(ids(pickQueue(tasks, DATE))).toEqual(['a', 'p2', 'p1', 'b']);
    });

    it('shows project tasks only when the inbox is empty', () => {
        const tasks = [task({ id: 'p', projectId: 'p', quadrant: 'schedule' }), task({ id: 'q', projectId: 'p', quadrant: 'do_first' })];

        expect(ids(pickQueue(tasks, DATE))).toEqual(['q', 'p']);
    });

    it('keeps the inbox in M3 order without project tasks', () => {
        const tasks = [task({ id: 'c' }), task({ id: 'b', quadrant: 'schedule' }), task({ id: 'a', quadrant: 'do_first' })];

        expect(ids(pickQueue(tasks, DATE))).toEqual(['a', 'b', 'c']);
    });
});

describe('pickReason', () => {
    it('reads a deadline within 6 days or past as due', () => {
        expect(pickReason(task({ projectId: 'p', dueOn: DATE }), DATE)).toBe('due');
        expect(pickReason(task({ projectId: 'p', dueOn: '2026-12-13' }), DATE)).toBe('due');
        expect(pickReason(task({ projectId: 'p', dueOn: '2026-12-01' }), DATE)).toBe('due');
        expect(pickReason(task({ dueOn: '2026-12-08' }), DATE)).toBe('due');
    });

    it('falls back to the quadrant when the deadline is 7 days away or more', () => {
        expect(pickReason(task({ projectId: 'p', quadrant: 'schedule', dueOn: '2026-12-14' }), DATE)).toBe('schedule');
    });

    it('reads an inbox task without a close deadline as inbox', () => {
        expect(pickReason(task({}), DATE)).toBe('inbox');
        expect(pickReason(task({ dueOn: '2026-12-20' }), DATE)).toBe('inbox');
    });

    it('names the quadrant of a project task, or unsorted', () => {
        for (const quadrant of ['do_first', 'delegate', 'eliminate'] as const) expect(pickReason(task({ projectId: 'p', quadrant }), DATE)).toBe(quadrant);
        expect(pickReason(task({ projectId: 'p' }), DATE)).toBe('unsorted');
    });
});
