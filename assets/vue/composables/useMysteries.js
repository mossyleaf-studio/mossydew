import { computed } from 'vue';
import { saveSettings, settings } from './useSettings.js';

export const mysteriesEnabled = computed(() => settings.mysteries ?? false);

export const chooseMysteries = (enabled) => saveSettings({ mysteries: enabled });
