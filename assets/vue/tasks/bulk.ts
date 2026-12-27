import type { Task } from './task.ts';

export function movePayload(task: Pick<Task, 'title' | 'notes' | 'dueOn' | 'recurrence'>, projectId: string | null) {
    return {
        title: task.title,
        notes: task.notes,
        projectId,
        dueOn: task.dueOn,
        recurrence: task.recurrence ? { interval: task.recurrence.interval, unit: task.recurrence.unit } : null,
    };
}

export function subtasksFirst<T extends Partial<Pick<Task, 'parentId'>>>(tasks: readonly T[]): T[] {
    return [...tasks].sort((a, b) => Number(!a.parentId) - Number(!b.parentId));
}

export function subtasksDeletedToo(tasks: readonly Pick<Task, 'id' | 'parentId' | 'subtaskCount'>[]) {
    const selected = new Set<string | null>(tasks.map((task) => task.id));
    return tasks.reduce((count, task) => count + task.subtaskCount - (selected.has(task.parentId) ? 1 : 0), 0);
}

export async function runEach<T>(tasks: readonly T[], action: (task: T) => unknown) {
    const passed: T[] = [];
    const errors: string[] = [];
    for (const task of tasks) {
        try {
            await action(task);
            passed.push(task);
        } catch (error) {
            errors.push((error as Error).message);
        }
    }
    return { done: passed.length, failed: errors.length, error: errors[0] ?? null, passed };
}

export function stillThere<T extends Pick<Task, 'id' | 'parentId'>>(tasks: readonly T[], deleted: readonly Pick<Task, 'id'>[]): T[] {
    const gone = new Set<string | null>(deleted.map((task) => task.id));
    return tasks.filter((task) => !gone.has(task.id) && !gone.has(task.parentId));
}

export const undoOrder = <T>(tasks: readonly T[]): T[] => [...tasks].reverse();
