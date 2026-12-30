import { sortTasks, type Sortable } from './compareTasks.ts';
import type { Task, Translate } from './task.ts';

export const ESTIMATES = [5, 15, 30, 60, 120, 240];
export const DAY_BUDGET = 300;
const HALF_DAY = 240;

export function durationWords(minutes: number, t: Translate) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (!hours) return t('tasks.estimate.minutes', { count: minutes });
    if (!rest) return t('tasks.estimate.hours', { count: hours });
    return t('tasks.estimate.hoursMinutes', { hours, minutes: rest, padded: String(rest).padStart(2, '0') });
}

export const durationLabel = (minutes: number, t: Translate) => (minutes === HALF_DAY ? t('tasks.estimate.halfDay') : durationWords(minutes, t));

export const doneAround = (now: number, minutes: number) => Math.ceil((now + minutes * 60_000) / 300_000) * 300_000;

export function dayBudget<T extends Sortable & Pick<Task, 'id' | 'done' | 'dueOn' | 'parentId' | 'estimateMinutes'>>(tasks: readonly T[], today: string, lowEnergy = false, exclude: string | null = null) {
    const open = sortTasks(tasks.filter((task) => !task.done));
    const listed = new Set<string | null>(open.map((task) => task.id));
    const items = open
        .filter((task) => !listed.has(task.parentId))
        .map((task) => {
            const subtasks = open.filter((subtask) => subtask.parentId === task.id);
            const minutes = task.estimateMinutes ?? subtasks.reduce((sum, subtask) => sum + (subtask.estimateMinutes ?? 0), 0);
            return { task, subtasks: subtasks.length, minutes };
        });
    const total = items.reduce((sum, item) => sum + item.minutes, 0);
    const over = total > (lowEnergy ? DAY_BUDGET / 2 : DAY_BUDGET);
    type Item = (typeof items)[number];
    type Movable = Item & { task: { estimateMinutes: number } };
    const movable = (item: Item): item is Movable => Boolean(item.task.id !== exclude && item.task.estimateMinutes && !item.subtasks && !(item.task.dueOn && item.task.dueOn <= today));
    const largest = items.filter(movable).reduce<Movable | null>((best, item) => (best && best.task.estimateMinutes > item.task.estimateMinutes ? best : item), null);
    return { total, over, unestimated: items.filter((item) => !item.minutes).length, suggestion: over ? (largest?.task ?? null) : null };
}
