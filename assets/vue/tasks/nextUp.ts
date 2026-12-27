import { dueText } from '../focus/due.js';
import { durationWords } from './estimates.ts';
import type { Task, Translate } from './task.ts';

export const SWAP_COUNT = 5;

export type NextReason = 'due' | 'started' | 'do_first' | 'schedule' | 'unsorted' | 'delegate' | 'eliminate' | 'small';

export interface NextEntry {
    task: Task;
    reason: NextReason;
    dueOn: string | null;
}

export interface DateWords {
    weekday: (day: string) => string;
    short: (day: string) => string;
    dayMonth: (day: string) => string;
}

export const shownEntry = <E extends { task: Pick<Task, 'id'> }>(next: readonly E[], shownId: string | null | undefined) => next.find((entry) => entry.task.id === shownId) ?? next[0] ?? null;

export const entryFor = <E extends { task: Pick<Task, 'id'> & Partial<Pick<Task, 'parentId'>> }>(next: readonly E[], task: Pick<Task, 'id'> & Partial<Pick<Task, 'parentId'>>) => next.find((entry) => entry.task.id === task.id || entry.task.parentId === task.id) ?? null;

export function swapTo(next: readonly { task: Pick<Task, 'id'> }[], shownId: string | null | undefined) {
    const choices = next.slice(0, SWAP_COUNT);
    const index = choices.findIndex((entry) => entry.task.id === shownId);
    return choices[(index + 1) % choices.length]!.task.id;
}

export function pickedOn(stored: string | null | undefined, date: string) {
    try {
        const pick = JSON.parse(String(stored)) as { date?: unknown; id?: string | null } | null;
        return pick?.date === date ? pick.id ?? null : null;
    } catch {
        return null;
    }
}

export function reasonWords(entry: { task: Partial<Pick<Task, 'estimateMinutes'>>; reason: NextReason; dueOn?: string | null }, today: string, t: Translate, dates: DateWords) {
    if (entry.reason === 'small') return entry.task.estimateMinutes ? t('today.next.reason.small', { duration: durationWords(entry.task.estimateMinutes, t) }) : t('today.next.reason.smallStep');
    if (entry.reason !== 'due') return t(`today.next.reason.${entry.reason}`);
    return dueText(entry.dueOn, today, t, dates);
}

export const runningTask = <T extends Pick<Task, 'id'>>(view: { next: readonly { task: T }[]; today: readonly T[]; earlier: readonly T[]; done: readonly T[] }, taskId: string) => [...view.next.map((entry) => entry.task), ...view.today, ...view.earlier, ...view.done].find((task) => task.id === taskId);
