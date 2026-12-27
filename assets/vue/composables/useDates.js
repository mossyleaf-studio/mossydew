import { computed, ref } from 'vue';
import { intlLocale } from '../i18n/locale.js';
import { timezone } from './useTimezone.js';
import { dayIn, parseDay, relativeDay } from '../tasks/days.ts';

const now = ref(new Date());
window.setInterval(() => { now.value = new Date(); }, 60_000);
const today = computed(() => dayIn(now.value, timezone.value));

const formats = new Map();
function format(options) {
    const key = JSON.stringify(options);
    if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(intlLocale(), options));
    return formats.get(key);
}

export function useDates() {
    return {
        now,
        today,
        weekday: (day) => format({ weekday: 'long' }).format(parseDay(day)),
        short: (day) => format({ weekday: 'short', day: 'numeric', month: 'short' }).format(parseDay(day)),
        long: (day) => format({ weekday: 'long', day: 'numeric', month: 'long' }).format(parseDay(day)),
        time: (moment) => format({ hour: 'numeric', minute: '2-digit', timeZone: timezone.value }).format(moment),
        dayMonth: (day) => format({ day: 'numeric', month: 'short' }).format(parseDay(day)),
        dayNumber: (day) => format({ day: 'numeric' }).format(parseDay(day)),
        dayOf: (timestamp) => dayIn(new Date(timestamp), timezone.value),
        date: (timestamp) => format({ dateStyle: 'medium', timeZone: timezone.value }).format(new Date(timestamp)),
        dateTime: (timestamp) => format({ dateStyle: 'medium', timeStyle: 'short', timeZone: timezone.value }).format(new Date(timestamp)),
        relative: (day) => relativeDay(day, today.value),
    };
}
