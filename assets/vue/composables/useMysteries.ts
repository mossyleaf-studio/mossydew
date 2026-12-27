import { ref } from 'vue';
import { useApi } from './useApi.ts';
import { useSession } from './useSession.ts';

export const mysteriesEnabled = ref(useSession()?.mysteries ?? false);

export async function chooseMysteries(enabled: boolean) {
    const previous = mysteriesEnabled.value;
    mysteriesEnabled.value = enabled;
    try {
        await useApi().put('/api/me/mysteries', { enabled });
    } catch (error) {
        mysteriesEnabled.value = previous;
        throw error;
    }
}
