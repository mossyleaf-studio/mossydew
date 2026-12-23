import { computed, watch } from 'vue';
import { saveSettings, settings } from './useSettings.js';
import { useToast } from './useToast.js';

export const adhdMode = computed(() => settings.adhdMode ?? false);

watch(adhdMode, (on) => {
    if (on) {
        document.documentElement.dataset.adhd = 'on';
    } else {
        delete document.documentElement.dataset.adhd;
    }
}, { immediate: true, flush: 'sync' });

export async function chooseAdhdMode(enabled) {
    try {
        await saveSettings({ adhdMode: enabled });
    } catch (error) {
        useToast().error(error.message);
    }
}
