import { daysBetween } from '../tasks/days.js';

export function dueWords(dueOn, today) {
    if (!dueOn) return null;
    const count = daysBetween(today, dueOn);
    if (count === 0 || count === 1) return { key: count ? 'tomorrow' : 'today', count, format: null };
    return { key: count > 0 ? 'soon' : 'past', count, format: Math.abs(count) < 7 ? 'weekday' : 'short' };
}
