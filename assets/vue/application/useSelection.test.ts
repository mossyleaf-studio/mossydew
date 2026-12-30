import { describe, expect, it, vi } from 'vitest';
import type { Task } from '../domain/tasks/task.ts';
import { useSelection, useSelectionRows } from './useSelection.ts';

vi.mock('./useTaskCompletion.ts', () => ({ settling: new Set(['held']) }));

describe('useSelection', () => {
    it('hands out the current task of the row, not the one that was selected', () => {
        const selection = useSelection();
        const rows = useSelectionRows();
        const tasks = selection.tasks;
        const before = () => ({ id: 'a', quadrant: 'do_first' }) as Task;
        const after = () => ({ id: 'a', quadrant: 'schedule' }) as Task;
        rows.show('a', before);
        selection.toggle(before());
        expect(tasks.value[0]!.quadrant).toBe('do_first');

        rows.show('a', after);
        rows.hide('a', before);

        expect(tasks.value[0]!.quadrant).toBe('schedule');
        selection.clear();
    });

    it('knows a selection started by the button from one made row by row', () => {
        const selection = useSelection();
        const task = { id: 'a' } as Task;
        selection.toggle(task);
        expect(selection.selecting.value).toBe(true);
        expect(selection.active.value).toBe(false);
        selection.clear();

        selection.start();
        selection.toggle(task);
        selection.toggle(task);
        expect(selection.active.value).toBe(true);
        expect(selection.selecting.value).toBe(true);

        selection.clear();
        expect(selection.active.value).toBe(false);
        expect(selection.selecting.value).toBe(false);
    });

    it('adds the open rows of a range, in either direction, and only toggles without a picked row', () => {
        const selection = useSelection();
        const rows = useSelectionRows();
        const order = ['a', 'done', 'held', 'b'];
        const tasks = order.map((id) => ({ id, done: id === 'done' }) as Task);
        tasks.forEach((task) => rows.show(task.id, () => task));

        expect(rows.extend(tasks[3]!, order)).toBe(false);
        expect(selection.tasks.value.map((task) => task.id)).toEqual(['b']);

        expect(rows.extend(tasks[0]!, order)).toBe(true);
        expect(selection.tasks.value.map((task) => task.id)).toEqual(['b', 'a']);

        selection.clear();
        selection.toggle(tasks[0]!);
        expect(rows.extend(tasks[3]!, ['b'])).toBe(false);
        expect(selection.count.value).toBe(2);
        selection.clear();
    });
});
