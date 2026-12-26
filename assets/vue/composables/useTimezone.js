import { ref } from 'vue';
import { useSession } from './useSession.js';

function known(zone) {
    try {
        new Intl.DateTimeFormat('en', { timeZone: zone });
        return zone;
    } catch {
        return undefined;
    }
}

export const timezone = ref(known(useSession()?.timezone));
