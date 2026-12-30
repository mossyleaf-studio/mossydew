import { ESTIMATES } from '../tasks/estimates.ts';

const MINUTE = 60_000;

export interface Timer {
    taskId: string;
    minutes: number;
    endsAt: number;
}

export const LENGTHS: readonly [number, ...number[]] = [5, 15, 25];
export const STALE_AFTER = 60 * MINUTE;

export const start = (taskId: string, minutes: number, now: number): Timer => ({ taskId, minutes, endsAt: now + minutes * MINUTE });
export const remaining = (timer: Timer, now: number) => Math.max(0, timer.endsAt - now);
export const isOver = (timer: Timer, now: number) => remaining(timer, now) === 0;
export const isStale = (timer: Timer, now: number) => now - timer.endsAt > STALE_AFTER;
export const resumable = (snapshot: Timer | null, current: Timer | null, now: number) => snapshot !== null && current === null && snapshot.endsAt > now;
export const justEnded = (timer: Timer, before: number, now: number) => timer.endsAt > before && timer.endsAt <= now && now - before < 2000;

const isLength = (minutes: unknown) => [...LENGTHS, ...ESTIMATES].some((length) => length === minutes);

function isTimer(value: unknown): value is Timer {
    if (typeof value !== 'object' || value === null) return false;
    if (!('taskId' in value && 'minutes' in value && 'endsAt' in value)) return false;
    return typeof value.taskId === 'string' && isLength(value.minutes) && Number.isFinite(value.endsAt);
}

export function parse(raw: string | null, now: number): Timer | null {
    try {
        const timer: unknown = JSON.parse(String(raw));
        return isTimer(timer) && remaining(timer, now) <= timer.minutes * MINUTE ? { taskId: timer.taskId, minutes: timer.minutes, endsAt: timer.endsAt } : null;
    } catch {
        return null;
    }
}

export const minutesLeft = (timer: Timer, now: number) => (remaining(timer, now) < MINUTE ? 0 : Math.ceil(remaining(timer, now) / MINUTE));
