import { reactive } from 'vue';
import { useApi } from '../infrastructure/useApi.ts';
import { useSession } from '../infrastructure/useSession.ts';
import type { Settings } from '../domain/settings/settings.ts';

export const settings = reactive<Partial<Settings>>(useSession()?.settings ?? {});

export async function saveSettings(changes: Partial<Settings>) {
    const previous = Object.fromEntries((Object.keys(changes) as (keyof Settings)[]).map((name) => [name, settings[name]]));
    Object.assign(settings, changes);
    try {
        await useApi().patch('/api/me/settings', changes);
    } catch (error) {
        Object.assign(settings, previous);
        throw error;
    }
}
