import { describe, expect, it } from 'vitest';
import { calmToday } from './calmToday.ts';
import type { Task } from './task.ts';

const TODAY = '2026-12-06';
let clock = 0;
const task = (id: string, overrides: Partial<Task> = {}) => ({
    id,
    parentId: null,
    done: false,
    quadrant: 'schedule',
    rank: 0,
    title: 'Task',
    plannedOn: null,
    dueOn: null,
    subtaskCount: 0,
    subtasksDone: 0,
    createdAt: `2026-12-01T10:${String(clock++).padStart(2, '0')}:00+00:00`,
    ...overrides,
} satisfies Partial<Task>);

const ids = (tasks: Pick<Task, 'id'>[]) => tasks.map((item) => item.id);
const plain = (count: number) => Array.from({ length: count }, (_, index) => task(`t${index + 1}`));

describe('calmToday', () => {
    it('leaves out the row of the task on the card', () => {
        const rows = plain(3);

        expect(ids(calmToday(rows, rows[1]!, TODAY).visible)).toEqual(['t1', 't3']);
    });

    it('leaves out the whole family when the card shows one of its steps', () => {
        const parent = task('parent', { subtaskCount: 2 });
        const tasks = [parent, task('step1', { parentId: 'parent' }), task('step2', { parentId: 'parent' }), task('other')];

        expect(ids(calmToday(tasks, { id: 'step1', parentId: 'parent' }, TODAY).visible)).toEqual(['other']);
    });

    it('shows the first 3 rows and folds the rest', () => {
        const { visible, folded, foldedCount } = calmToday(plain(6), null, TODAY);

        expect([ids(visible), ids(folded), foldedCount]).toEqual([['t1', 't2', 't3'], ['t4', 't5', 't6'], 3]);
    });

    it('never folds a due row, wherever it sits', () => {
        const tasks = [...plain(4), task('late', { dueOn: '2026-12-01', quadrant: 'eliminate' }), task('t6')];

        const { visible, foldedCount } = calmToday(tasks, null, TODAY);

        expect([ids(visible), foldedCount]).toEqual([['t1', 't2', 't3', 'late'], 2]);
    });

    it('keeps a family together when only its subtask is due', () => {
        const parent = task('parent', { subtaskCount: 1, quadrant: 'eliminate' });
        const tasks = [...plain(4), parent, task('step', { parentId: 'parent', dueOn: TODAY })];

        const { visible, folded } = calmToday(tasks, null, TODAY);

        expect([ids(visible).slice(-2), ids(folded)]).toEqual([['parent', 'step'], ['t4']]);
    });

    it('does not fold anything with 3 rows or fewer', () => {
        expect(calmToday(plain(3), null, TODAY)).toMatchObject({ folded: [], foldedCount: 0 });
    });

    it('does not count tomorrow as due', () => {
        const tasks = [...plain(3), task('tomorrow', { dueOn: '2026-12-07', quadrant: 'eliminate' })];

        expect(calmToday(tasks, null, TODAY).foldedCount).toBe(1);
    });
});
