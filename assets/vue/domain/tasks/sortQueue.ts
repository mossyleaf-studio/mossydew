import { sortTasks, type Sortable } from './compareTasks.ts';
import { withoutPending } from './withoutPending.ts';
import type { Task } from './task.ts';

export function sortQueue<T extends Sortable & Pick<Task, 'id' | 'done' | 'parentId' | 'plannedOn'>>(tasks: readonly T[], pending: ReadonlySet<string>, ids: readonly string[] | null = null): T[] {
    const open = withoutPending(tasks, pending).filter((task) => !task.done && task.parentId === null && task.plannedOn === null);
    return ids ? ids.map((id) => open.find((task) => task.id === id)).filter((task): task is T => Boolean(task)) : sortTasks(open);
}

export function putBack<T extends Pick<Task, 'id'>>(queue: T[], position: number, id: string) {
    const index = queue.findIndex((task) => task.id === id);
    if (index === -1 || index >= position) return { queue, position };
    return { queue: queue.toSpliced(index, 1).toSpliced(position - 1, 0, ...queue.slice(index, index + 1)), position: position - 1 };
}

export function putBehind<T extends Pick<Task, 'id'>>(queue: T[], position: number, id: string) {
    const index = queue.findIndex((task) => task.id === id);
    if (index < position) return { queue, position };
    return { queue: queue.toSpliced(index, 1).toSpliced(position, 0, ...queue.slice(index, index + 1)), position: position + 1 };
}
