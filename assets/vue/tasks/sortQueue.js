import { sortTasks } from './compareTasks.js';
import { withoutPending } from './pendingDeletes.js';

export function sortQueue(tasks, ids = null) {
    const open = withoutPending(tasks).filter((task) => !task.done && task.parentId === null && task.plannedOn === null);
    return ids ? ids.map((id) => open.find((task) => task.id === id)).filter(Boolean) : sortTasks(open);
}

export function putBack(queue, position, id) {
    const index = queue.findIndex((task) => task.id === id);
    if (index === -1 || index >= position) return { queue, position };
    return { queue: queue.toSpliced(index, 1).toSpliced(position - 1, 0, queue[index]), position: position - 1 };
}
