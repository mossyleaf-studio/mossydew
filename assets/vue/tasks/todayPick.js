import { sortTasks } from './compareTasks.js';
import { daysBetween } from './days.js';
import { withoutPending } from './pendingDeletes.js';

const notOnToday = (task, date) => (task.plannedOn === null ? task.dueOn === null || task.dueOn > date : task.plannedOn > date);

export function pickQueue(tasks, date) {
    const open = sortTasks(withoutPending(tasks).filter((task) => !task.done && task.parentId === null && notOnToday(task, date)));
    const inbox = open.filter((task) => task.projectId === null && task.plannedOn === null);
    return [...inbox.slice(0, 1), ...open.filter((task) => task.projectId !== null), ...inbox.slice(1)];
}

export function pickReason(task, date) {
    if (task.dueOn && daysBetween(date, task.dueOn) < 7) return 'due';
    if (task.projectId === null) return 'inbox';
    return task.quadrant ?? 'unsorted';
}
