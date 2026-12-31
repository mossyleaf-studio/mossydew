import { computed } from 'vue';
import { saveSettings, settings } from './useSettings.ts';
import { DESIGNS, THEMES, type Theme } from '../domain/settings/theme.ts';

export function useTheme() {
    return {
        theme: computed(() => settings.theme ?? THEMES[0]),
        design: computed(() => settings.design ?? DESIGNS[0]),
        choose: ({ background, accent }: Theme) => saveSettings({ theme: { background, accent } }),
        chooseDesign: (design: string) => saveSettings({ design }),
        chooseIcons: (icons: string) => saveSettings({ icons }),
    };
}
