import { computed, ref } from 'vue';
import { intlLocale } from '../i18n/locale.ts';
import { timezone } from './useTimezone.ts';
import { dayIn, parseDay, relativeDay } from '../tasks/days.ts';

const now = ref(new Date());
window.setInterval(() => { now.value = new Date(); }, 60_000);
const today = computed(() => dayIn(now.value, timezone.value));

const formats = new Map<string, Intl.DateTimeFormat>();
function format(options: Intl.DateTimeFormatOptions) {
    const key = JSON.stringify(options);
    if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(intlLocale(), options));
    return formats.get(key)!;
}

export function useDates() {
    return {
        now,
        today,
        weekday: (day: string) => format({ weekday: 'long' }).format(parseDay(day)),
        short: (day: string) => format({ weekday: 'short', day: 'numeric', month: 'short' }).format(parseDay(day)),
        long: (day: string) => format({ weekday: 'long', day: 'numeric', month: 'long' }).format(parseDay(day)),
        time: (moment: Date | number) => format({ hour: 'numeric', minute: '2-digit', timeZone: timezone.value }).format(moment),
        dayMonth: (day: string) => format({ day: 'numeric', month: 'short' }).format(parseDay(day)),
        dayOf: (timestamp: string | number) => dayIn(new Date(timestamp), timezone.value),
        date: (timestamp: string | number) => format({ dateStyle: 'medium', timeZone: timezone.value }).format(new Date(timestamp)),
        dateTime: (timestamp: string | number) => format({ dateStyle: 'medium', timeStyle: 'short', timeZone: timezone.value }).format(new Date(timestamp)),
        relative: (day: string) => relativeDay(day, today.value),
    };
}
