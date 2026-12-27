import type { Task } from './task.ts';

export type Nestable = Pick<Task, 'id' | 'subtaskCount'> & Partial<Pick<Task, 'parentId' | 'recurrence'>>;

const byCreation = (a: Pick<Task, 'id' | 'createdAt'>, b: Pick<Task, 'id' | 'createdAt'>) => (a.createdAt === b.createdAt ? a.id.localeCompare(b.id) : a.createdAt.localeCompare(b.createdAt));

export function hasOpenSubtasks(task: Pick<Task, 'done' | 'subtasksDone' | 'subtaskCount'>) {
    return !task.done && task.subtasksDone < task.subtaskCount;
}

export const canMakeSmaller = (task: Pick<Task, 'done' | 'subtasksDone' | 'subtaskCount'> & Partial<Pick<Task, 'parentId'>>) => !task.parentId && !task.done && task.subtasksDone === task.subtaskCount;

export function nestSubtasks<T extends Pick<Task, 'id' | 'createdAt'> & Partial<Pick<Task, 'parentId'>>>(tasks: readonly T[]) {
    const listed = new Set(tasks.map((task) => task.id));
    const isNested = (task: T) => task.parentId !== null && task.parentId !== undefined && listed.has(task.parentId);
    const children = new Map<string | null | undefined, T[]>();
    tasks.filter(isNested).forEach((task) => {
        children.set(task.parentId, [...(children.get(task.parentId) ?? []), task]);
    });

    return tasks
        .filter((task) => !isNested(task))
        .map((task) => ({ task, subtasks: (children.get(task.id) ?? []).sort(byCreation) }));
}

export function canNest(dragged: Nestable | null | undefined, target: Nestable | null | undefined) {
    if (!dragged || !target || dragged.id === target.id) return false;
    if (dragged.parentId === target.id) return false;
    return !target.parentId && !dragged.subtaskCount && !dragged.recurrence;
}

export function parentsMoving<T extends Pick<Task, 'quadrant' | 'done' | 'subtasksDone' | 'subtaskCount'>>(tasks: readonly T[], quadrant: Task['quadrant']) {
    return tasks.filter((task) => task.quadrant !== quadrant && hasOpenSubtasks(task));
}

export const nextStep = <T extends Pick<Task, 'done'>>(subtasks: readonly T[]) => subtasks.find((subtask) => !subtask.done) ?? null;
