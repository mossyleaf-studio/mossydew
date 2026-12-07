import { ESTIMATES } from '../tasks/estimates.js';

const MINUTE = 60_000;

export const LENGTHS = [5, 15, 25];
export const STALE_AFTER = 60 * MINUTE;

export const start = (taskId, minutes, now) => ({ taskId, minutes, endsAt: now + minutes * MINUTE });
export const remaining = (timer, now) => Math.max(0, timer.endsAt - now);
export const isOver = (timer, now) => remaining(timer, now) === 0;
export const isStale = (timer, now) => now - timer.endsAt > STALE_AFTER;
export const resumable = (snapshot, current, now) => snapshot !== null && current === null && snapshot.endsAt > now;
export const justEnded = (timer, before, now) => timer.endsAt > before && timer.endsAt <= now && now - before < 2000;

export function parse(raw, now) {
    try {
        const timer = JSON.parse(raw);
        const valid = typeof timer?.taskId === 'string' && [...LENGTHS, ...ESTIMATES].includes(timer.minutes) && Number.isFinite(timer.endsAt);
        return valid && remaining(timer, now) <= timer.minutes * MINUTE ? { taskId: timer.taskId, minutes: timer.minutes, endsAt: timer.endsAt } : null;
    } catch {
        return null;
    }
}

export const minutesLeft = (timer, now) => (remaining(timer, now) < MINUTE ? 0 : Math.ceil(remaining(timer, now) / MINUTE));
