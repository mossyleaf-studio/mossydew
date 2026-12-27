import { computed } from 'vue';
import { settings } from './useSettings.js';

function known(zone) {
    try {
        new Intl.DateTimeFormat('en', { timeZone: zone });
        return zone;
    } catch {
        return undefined;
    }
}

export const savedTimezone = computed(() => settings.timezone);
export const timezone = computed(() => known(savedTimezone.value));
