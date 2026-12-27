import { computed, ref } from 'vue';
import { useSession } from './useSession.ts';

function known(zone: string | undefined) {
    try {
        new Intl.DateTimeFormat('en', { timeZone: zone });
        return zone;
    } catch {
        return undefined;
    }
}

export const savedTimezone = ref(useSession()?.timezone);
export const timezone = computed(() => known(savedTimezone.value));
