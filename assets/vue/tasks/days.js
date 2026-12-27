export const FIRST_DAY = '2000-01-01';
export const LAST_DAY = '2099-12-31';

const pad = (value) => String(value).padStart(2, '0');

export function isoDay(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dayIn(instant, timeZone) {
    const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
    const { year, month, day } = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${year}-${month}-${day}`;
}

export function parseDay(day) {
    const [year, month, date] = day.split('-').map(Number);
    return new Date(year, month - 1, date);
}

export function addDays(day, count) {
    const date = parseDay(day);
    date.setDate(date.getDate() + count);
    return isoDay(date);
}

export function nextMonday(day) {
    return addDays(day, ((8 - parseDay(day).getDay()) % 7) || 7);
}

export function daysBetween(from, to) {
    return Math.round((parseDay(to) - parseDay(from)) / 86_400_000);
}

export function relativeDay(day, today) {
    if (day === null || day === undefined) return null;
    const distance = daysBetween(today, day);
    if (distance === 0) return 'today';
    if (distance === 1) return 'tomorrow';
    if (distance === -1) return 'yesterday';
    if (distance > 1 && distance < 7) return 'weekday';
    return distance < 0 ? 'past' : 'later';
}

export function pastDay(day, today) {
    const distance = daysBetween(day, today);
    if (distance === 1) return 'yesterday';
    return distance < 7 ? 'weekday' : 'past';
}

export function isOverdue(task, today) {
    return !task.done && task.dueOn !== null && task.dueOn < today;
}

export function isPlannedFor(task, day) {
    return task.plannedOn !== null && task.plannedOn <= day;
}
