import { reactive } from 'vue';
import { useApi } from './useApi.js';
import { useSession } from './useSession.js';

export const settings = reactive(useSession()?.settings ?? {});

export async function saveSettings(changes) {
    const previous = Object.fromEntries(Object.keys(changes).map((name) => [name, settings[name]]));
    Object.assign(settings, changes);
    try {
        await useApi().patch('/api/me/settings', changes);
    } catch (error) {
        Object.assign(settings, previous);
        throw error;
    }
}
