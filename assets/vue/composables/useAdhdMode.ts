import { ref, watch } from 'vue';
import { useApi } from './useApi.ts';
import { useSession } from './useSession.ts';
import { useToast } from './useToast.ts';

export const adhdMode = ref(useSession()?.adhdMode ?? false);

watch(adhdMode, (on) => {
    if (on) {
        document.documentElement.dataset['adhd'] = 'on';
    } else {
        delete document.documentElement.dataset['adhd'];
    }
}, { immediate: true, flush: 'sync' });

export async function chooseAdhdMode(enabled: boolean) {
    const previous = adhdMode.value;
    adhdMode.value = enabled;
    try {
        await useApi().put('/api/me/adhd-mode', { enabled });
    } catch (error) {
        adhdMode.value = previous;
        useToast().error((error as Error).message);
    }
}
