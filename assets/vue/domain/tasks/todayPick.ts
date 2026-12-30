import { sortTasks, type Sortable } from './compareTasks.ts';
import { daysBetween } from './days.ts';
import { withoutPending } from './withoutPending.ts';
import type { Task } from './task.ts';

const notOnToday = (task: Pick<Task, 'plannedOn' | 'dueOn'>, date: string) => (task.plannedOn === null ? task.dueOn === null || task.dueOn > date : task.plannedOn > date);

export function pickQueue<T extends Sortable & Pick<Task, 'done' | 'parentId' | 'plannedOn' | 'projectId'>>(tasks: readonly T[], date: string, pending: ReadonlySet<string>) {
    const open = sortTasks(withoutPending(tasks, pending).filter((task) => !task.done && task.parentId === null && notOnToday(task, date)));
    const inbox = open.filter((task) => task.projectId === null && task.plannedOn === null);
    return [...inbox.slice(0, 1), ...open.filter((task) => task.projectId !== null), ...inbox.slice(1)];
}

export function pickReason(task: Pick<Task, 'dueOn' | 'projectId' | 'quadrant'>, date: string) {
    if (task.dueOn && daysBetween(date, task.dueOn) < 7) return 'due';
    if (task.projectId === null) return 'inbox';
    return task.quadrant ?? 'unsorted';
}
