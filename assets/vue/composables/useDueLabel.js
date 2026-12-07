import { useI18n } from 'vue-i18n';
import { wasDueText } from '../focus/due.js';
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

    const wasDueLabel = (day) => wasDueText(day, dates.today.value, t, dates);

    return { dayLabel, dueLabel: (day, calm) => (calm ? wasDueLabel(day) : t('tasks.due', { day: dayLabel(day) })) };
}
