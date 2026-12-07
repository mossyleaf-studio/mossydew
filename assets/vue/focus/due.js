import { daysBetween, pastDay } from '../tasks/days.js';

export function wasDueText(day, today, t, dates) {
    const when = pastDay(day, today);
    return t(`tasks.wasDue.${when}`, { weekday: dates.weekday(day), date: when === 'past' ? dates.short(day) : dates.dayMonth(day) });
}

export function dueText(day, today, t, dates) {
    const count = daysBetween(today, day);
    if (count < 0) return wasDueText(day, today, t, dates);
    if (count < 2) return t(count ? 'focus.due.tomorrow' : 'focus.due.today');
    return t('focus.due.soon', { count, day: count < 7 ? dates.weekday(day) : dates.short(day) });
}
