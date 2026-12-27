import type { Task } from './task.ts';

export const FIRST_DAY = '2000-01-01';
export const LAST_DAY = '2099-12-31';

const pad = (value: number) => String(value).padStart(2, '0');

export function isoDay(date: Date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dayIn(instant: Date | number, timeZone: string | undefined) {
    const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
    const { year, month, day } = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${year}-${month}-${day}`;
}

export function parseDay(day: string) {
    const [year, month, date] = day.split('-').map(Number) as [number, number, number];
    return new Date(year, month - 1, date);
}

export function addDays(day: string, count: number) {
    const date = parseDay(day);
    date.setDate(date.getDate() + count);
    return isoDay(date);
}

export function nextMonday(day: string) {
    return addDays(day, ((8 - parseDay(day).getDay()) % 7) || 7);
}

export function daysBetween(from: string, to: string) {
    return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86_400_000);
}

export function relativeDay(day: string | null | undefined, today: string) {
    if (day === null || day === undefined) return null;
    const distance = daysBetween(today, day);
    if (distance === 0) return 'today';
    if (distance === 1) return 'tomorrow';
    if (distance === -1) return 'yesterday';
    if (distance > 1 && distance < 7) return 'weekday';
    return distance < 0 ? 'past' : 'later';
}

export function pastDay(day: string, today: string) {
    const distance = daysBetween(day, today);
    if (distance === 1) return 'yesterday';
    return distance < 7 ? 'weekday' : 'past';
}

export function isOverdue(task: Pick<Task, 'done' | 'dueOn'>, today: string) {
    return !task.done && task.dueOn !== null && task.dueOn < today;
}

export function isPlannedFor(task: Pick<Task, 'plannedOn'>, day: string) {
    return task.plannedOn !== null && task.plannedOn <= day;
}
