import type { Recurrence, RecurrenceUnit } from './task.ts';

export const RECURRENCE_UNITS: readonly RecurrenceUnit[] = ['day', 'week', 'month', 'year'];
export const MIN_INTERVAL = 1;
export const MAX_INTERVAL = 365;

export function parseInterval(text: string | number | null | undefined) {
    const value = String(text ?? '').trim();
    if (!/^\d+$/.test(value)) return null;
    const interval = Number(value);
    return interval >= MIN_INTERVAL && interval <= MAX_INTERVAL ? interval : null;
}

export function recurrenceLabel(recurrence: Recurrence | null | undefined, t: (key: string, count: number) => string) {
    if (!recurrence) return null;
    return t(`tasks.repeat.every.${recurrence.unit}`, recurrence.interval);
}
