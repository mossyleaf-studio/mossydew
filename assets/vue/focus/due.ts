import { daysBetween, pastDay } from '../tasks/days.ts';
import type { DateWords } from '../tasks/nextUp.ts';
import type { Translate } from '../tasks/task.ts';

export function wasDueText(day: string, today: string, t: Translate, dates: DateWords) {
    const when = pastDay(day, today);
    return t(`tasks.wasDue.${when}`, { weekday: dates.weekday(day), date: when === 'past' ? dates.short(day) : dates.dayMonth(day) });
}

export function dueText(day: string, today: string, t: Translate, dates: DateWords) {
    const count = daysBetween(today, day);
    if (count < 0) return wasDueText(day, today, t, dates);
    if (count < 2) return t(count ? 'focus.due.tomorrow' : 'focus.due.today');
    return t('focus.due.soon', { count, day: count < 7 ? dates.weekday(day) : dates.short(day) });
}
