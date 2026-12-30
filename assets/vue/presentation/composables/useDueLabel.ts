import { useI18n } from 'vue-i18n';
import { wasDueText } from '../../domain/focus/due.ts';
import { useDates } from '../../application/useDates.ts';

export function useDueLabel() {
    const { t } = useI18n();
    const dates = useDates();

    function dayLabel(day: string) {
        const relative = dates.relative(day);
        if (relative === 'weekday') return dates.weekday(day);
        if (relative === 'past' || relative === 'later') return dates.short(day);
        return t(`tasks.days.${relative}`);
    }

    const wasDueLabel = (day: string): string => wasDueText(day, dates.today.value, t, dates);

    return { dayLabel, dueLabel: (day: string, calm?: boolean) => (calm ? wasDueLabel(day) : t('tasks.due', { day: dayLabel(day) })) };
}
