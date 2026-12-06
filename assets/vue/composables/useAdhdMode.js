import { ref, watch } from 'vue';
import { useApi } from './useApi.js';
import { useSession } from './useSession.js';
import { useToast } from './useToast.js';

export const adhdMode = ref(useSession()?.adhdMode ?? false);

watch(adhdMode, (on) => {
    if (on) {
        document.documentElement.dataset.adhd = 'on';
    } else {
        delete document.documentElement.dataset.adhd;
    }
}, { immediate: true, flush: 'sync' });

export async function chooseAdhdMode(enabled) {
    const previous = adhdMode.value;
    adhdMode.value = enabled;
    try {
        await useApi().put('/api/me/adhd-mode', { enabled });
    } catch (error) {
        adhdMode.value = previous;
        useToast().error(error.message);
    }
}
