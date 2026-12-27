import { quadrantPriority } from './quadrants.ts';
import type { Task } from './task.ts';

export type Sortable = Pick<Task, 'id' | 'done' | 'quadrant' | 'rank' | 'dueOn' | 'createdAt'>;

const byNullableAscending = (a: string | null | undefined, b: string | null | undefined) => {
    if (a === b) return 0;
    if (a === null || a === undefined) return 1;
    if (b === null || b === undefined) return -1;
    return a < b ? -1 : 1;
};

export function compareTasks(a: Sortable, b: Sortable) {
    return Number(a.done) - Number(b.done)
        || quadrantPriority(a.quadrant) - quadrantPriority(b.quadrant)
        || a.rank - b.rank
        || byNullableAscending(a.dueOn, b.dueOn)
        || byNullableAscending(a.createdAt, b.createdAt)
        || byNullableAscending(a.id, b.id);
}

export function sortTasks<T extends Sortable>(tasks: readonly T[]): T[] {
    return [...tasks].sort(compareTasks);
}
