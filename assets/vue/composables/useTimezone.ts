import { computed } from 'vue';
import { settings } from './useSettings.ts';

function known(zone: string | undefined) {
    try {
        new Intl.DateTimeFormat('en', { timeZone: zone });
        return zone;
    } catch {
        return undefined;
    }
}

export const savedTimezone = computed(() => settings.timezone);
export const timezone = computed(() => known(savedTimezone.value));
