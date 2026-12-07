import { useI18n } from 'vue-i18n';
import { pastDay } from '../tasks/days.js';
import { useDates } from './useDates.js';

export function useDueLabel() {
    const { t } = useI18n();
    const dates = useDates();

    function dayLabel(day) {
        const relative = dates.relative(day);
        if (relative === 'weekday') return dates.weekday(day);
        if (relative === 'past' || relative === 'later') return dates.short(day);
        return t(`tasks.days.${relative}`);
    }

    function wasDueLabel(day) {
        const when = pastDay(day, dates.today.value);
        return t(`tasks.wasDue.${when}`, { weekday: dates.weekday(day), date: when === 'past' ? dates.short(day) : dates.dayMonth(day) });
    }

    return { dayLabel, dueLabel: (day, calm) => (calm ? wasDueLabel(day) : t('tasks.due', { day: dayLabel(day) })) };
}
