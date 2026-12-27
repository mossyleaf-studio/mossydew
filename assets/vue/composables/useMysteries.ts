import { computed } from 'vue';
import { saveSettings, settings } from './useSettings.ts';

export const mysteriesEnabled = computed(() => settings.mysteries ?? false);

export const chooseMysteries = (enabled: boolean) => saveSettings({ mysteries: enabled });
