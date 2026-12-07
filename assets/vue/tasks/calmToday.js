import { sortTasks } from './compareTasks.js';
import { nestSubtasks } from './subtasks.js';

const VISIBLE = 3;
const flat = (rows) => rows.flatMap(({ task, subtasks }) => [task, ...subtasks]);

export function calmToday(tasks, shown, today) {
    const isDue = (task) => Boolean(task.dueOn) && task.dueOn <= today;
    const rows = nestSubtasks(sortTasks(tasks)).filter(({ task }) => !shown || (task.id !== shown.id && task.id !== shown.parentId));
    const visible = (row, index) => index < VISIBLE || [row.task, ...row.subtasks].some(isDue);
    const folded = rows.filter((row, index) => !visible(row, index));
    return { visible: flat(rows.filter(visible)), folded: flat(folded), foldedCount: folded.length };
}
