import { watch, type Ref } from 'vue';
import { isDark, type Theme } from '../../domain/settings/theme.ts';

export function useRootTheme(theme: Readonly<Ref<Theme>>, design: Readonly<Ref<string>>) {
    watch(theme, (shown) => {
        const root = document.documentElement.style;
        root.setProperty('--theme-background', shown.background);
        root.setProperty('--theme-accent', shown.accent);
        root.setProperty('color-scheme', isDark(shown) ? 'dark' : 'light');
    });

    watch(design, (shown) => {
        if (shown === 'cozy') document.documentElement.dataset['design'] = shown;
        else delete document.documentElement.dataset['design'];
    });
}
