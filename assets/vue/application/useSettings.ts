import { reactive } from 'vue';
import { patchSettings } from '../infrastructure/api/settings.ts';
import { useSession } from '../infrastructure/useSession.ts';
import type { Settings } from '../domain/settings/settings.ts';

export const settings = reactive<Partial<Settings>>(useSession()?.settings ?? {});

export async function saveSettings(changes: Partial<Settings>) {
    const previous = Object.fromEntries((Object.keys(changes) as (keyof Settings)[]).map((name) => [name, settings[name]]));
    Object.assign(settings, changes);
    try {
        await patchSettings(changes);
    } catch (error) {
        Object.assign(settings, previous);
        throw error;
    }
}
