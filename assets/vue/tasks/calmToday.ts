import { sortTasks, type Sortable } from './compareTasks.ts';
import { nestSubtasks } from './subtasks.ts';
import type { Task } from './task.ts';

const VISIBLE = 3;
const flat = <T>(rows: readonly { task: T; subtasks: T[] }[]): T[] => rows.flatMap(({ task, subtasks }) => [task, ...subtasks]);

export function calmToday<T extends Sortable & Pick<Task, 'id' | 'parentId' | 'dueOn'>>(tasks: readonly T[], shown: Pick<Task, 'id' | 'parentId'> | null, today: string) {
    const isDue = (task: T) => !!task.dueOn && task.dueOn <= today;
    const rows = nestSubtasks(sortTasks(tasks)).filter(({ task }) => !shown || (task.id !== shown.id && task.id !== shown.parentId));
    const visible = (row: { task: T; subtasks: T[] }, index: number) => index < VISIBLE || [row.task, ...row.subtasks].some(isDue);
    const folded = rows.filter((row, index) => !visible(row, index));
    return { visible: flat(rows.filter(visible)), folded: flat(folded), foldedCount: folded.length };
}
