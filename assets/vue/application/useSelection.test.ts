import { describe, expect, it, vi } from 'vitest';
import type { Task } from '../domain/tasks/task.ts';
import { useSelection } from './useSelection.ts';

vi.mock('./useTaskCompletion.ts', () => ({ settling: new Set() }));

describe('useSelection', () => {
    it('hands out the current task of the row, not the one that was selected', () => {
        const selection = useSelection();
        const tasks = selection.tasks;
        const before = () => ({ id: 'a', quadrant: 'do_first' }) as Task;
        const after = () => ({ id: 'a', quadrant: 'schedule' }) as Task;
        selection.show('a', before);
        selection.toggle(before());
        expect(tasks.value[0]!.quadrant).toBe('do_first');

        selection.show('a', after);
        selection.hide('a', before);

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
});
