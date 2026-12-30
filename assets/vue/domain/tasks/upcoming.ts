import { sortTasks, type Sortable } from './compareTasks.ts';

export function groupByDay<T extends Sortable>(days: readonly string[], tasks: readonly T[]) {
    return days.map((day) => ({ day, tasks: sortTasks(tasks.filter((task) => (task.plannedOn ?? task.dueOn) === day)) }));
}
