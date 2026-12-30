import { describe, expect, it } from 'vitest';
import { movePayload, runEach, stillThere, subtasksDeletedToo, subtasksFirst, undoOrder } from './bulk.ts';
import type { Task } from './task.ts';

describe('bulk actions', () => {
    it('moves a task with the whole edit payload, so nothing else is cleared', () => {
        const task: Parameters<typeof movePayload>[0] & Pick<Task, 'projectId'> = { title: 'Mix', notes: 'Bus', projectId: 'a', dueOn: '2026-10-20', recurrence: { interval: 2, unit: 'week' } };

        expect(movePayload(task, 'b')).toEqual({ title: 'Mix', notes: 'Bus', projectId: 'b', dueOn: '2026-10-20', recurrence: { interval: 2, unit: 'week' } });
        expect(movePayload({ ...task, recurrence: null }, null).recurrence).toBeNull();
    });

    it('counts the subtasks a deletion takes along, not those selected themselves', () => {
        const parent = { id: 'parent', parentId: null, subtaskCount: 3 };
        const child = { id: 'child', parentId: 'parent', subtaskCount: 0 };
        const other = { id: 'other', parentId: 'elsewhere', subtaskCount: 0 };

        expect(subtasksDeletedToo([parent, child, other])).toBe(2);
        expect(subtasksDeletedToo([child, other])).toBe(0);
    });

    it('completes subtasks before their parents', () => {
        const order = subtasksFirst([{ id: 'parent', parentId: null }, { id: 'loose' }, { id: 'child', parentId: 'parent' }]).map((task) => task.id);

        expect(order).toEqual(['child', 'parent', 'loose']);
    });

    it('runs every task in turn and reports the refused ones', async () => {
        const seen: number[] = [];
        const refusal = new Error('Refused');
        const report = await runEach([{ id: 1 }, { id: 2 }, { id: 3 }], async (task) => {
            seen.push(task.id);
            if (task.id === 2) throw refusal;
        });

        expect(seen).toEqual([1, 2, 3]);
        expect(report).toEqual({ done: 2, failed: 1, error: refusal, passed: [{ id: 1 }, { id: 3 }] });
    });

    it('keeps a task only when neither its delete nor its parent\'s went through', () => {
        const child = { id: 'child', parentId: 'parent' };
        const parent = { id: 'parent', parentId: null };

        expect(stillThere([child, parent], [parent])).toEqual([]);
        expect(stillThere([child, parent], [child])).toEqual([parent]);
        expect(stillThere([child, parent], [])).toEqual([child, parent]);
    });

    it('undoes only the tasks that went through, last completed first', () => {
        const passed = [{ id: 'child' }, { id: 'parent' }];

        expect(undoOrder(passed).map((task) => task.id)).toEqual(['parent', 'child']);
        expect(passed[0]!.id).toBe('child');
    });
});
