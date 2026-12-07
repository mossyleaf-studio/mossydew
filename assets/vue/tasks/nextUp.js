import { dueText } from '../focus/due.js';
import { durationWords } from './estimates.js';

export const SWAP_COUNT = 5;

export const shownEntry = (next, shownId) => next.find((entry) => entry.task.id === shownId) ?? next[0] ?? null;

export const entryFor = (next, task) => next.find((entry) => entry.task.id === task.id || entry.task.parentId === task.id) ?? null;

export function swapTo(next, shownId) {
    const choices = next.slice(0, SWAP_COUNT);
    const index = choices.findIndex((entry) => entry.task.id === shownId);
    return choices[(index + 1) % choices.length].task.id;
}

export function pickedOn(stored, date) {
    try {
        const pick = JSON.parse(stored);
        return pick?.date === date ? pick.id ?? null : null;
    } catch {
        return null;
    }
}

export function reasonWords(entry, today, t, dates) {
    if (entry.reason === 'small') return entry.task.estimateMinutes ? t('today.next.reason.small', { duration: durationWords(entry.task.estimateMinutes, t) }) : t('today.next.reason.smallStep');
    if (entry.reason !== 'due') return t(`today.next.reason.${entry.reason}`);
    return dueText(entry.dueOn, today, t, dates);
}

export const runningTask = (view, taskId) => [...view.next.map((entry) => entry.task), ...view.today, ...view.earlier, ...view.done].find((task) => task.id === taskId);
