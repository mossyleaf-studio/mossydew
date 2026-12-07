import { dueWords } from '../focus/due.js';
import { durationWords } from './estimates.js';

export const shownEntry = (next, shownId) => next.find((entry) => entry.task.id === shownId) ?? next[0] ?? null;

export function swapTo(next, shownId) {
    const index = next.findIndex((entry) => entry.task.id === shownId);
    return next[(index + 1) % next.length].task.id;
}

export function reasonWords(entry, today, t, dates) {
    if (entry.reason === 'small') return entry.task.estimateMinutes ? t('today.next.reason.small', { duration: durationWords(entry.task.estimateMinutes, t) }) : t('today.next.reason.smallStep');
    if (entry.reason !== 'due') return t(`today.next.reason.${entry.reason}`);
    const due = dueWords(entry.dueOn, today);
    return t(`focus.due.${due.key}`, { count: due.count, day: due.format && dates[due.format](entry.dueOn) });
}
