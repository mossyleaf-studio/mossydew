import { saveSettings, settings } from './useSettings.ts';

interface Theme {
    background: string;
    accent: string;
}

export const THEMES: readonly [Theme & { name: string }, ...(Theme & { name: string })[]] = [
    { name: 'moss', background: '#f5f5f3', accent: '#5b7f3a' },
    { name: 'terracotta', background: '#f7f2ec', accent: '#b0532c' },
    { name: 'fjord', background: '#eef2f5', accent: '#2f6a8f' },
    { name: 'plum', background: '#f6f2f6', accent: '#7a4d84' },
    { name: 'night', background: '#1d201b', accent: '#93bb6c' },
];

export const DESIGNS: readonly [string, ...string[]] = ['classic', 'cozy'];

const DARK_LUMINANCE = 0.24;

const linear = (channel: number) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);

function luminance(color: string) {
    const channel = (start: number) => linear(parseInt(color.slice(start, start + 2), 16) / 255);
    const [red, green, blue] = [channel(1), channel(3), channel(5)];

    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export const themeNamed = (name: string) => THEMES.find((theme) => theme.name === name);

export const presetOf = ({ background, accent }: Theme) => THEMES.find((theme) => theme.background === background && theme.accent === accent)?.name ?? '';

export function applyTheme({ background, accent }: Theme) {
    const root = document.documentElement.style;
    root.setProperty('--theme-background', background);
    root.setProperty('--theme-accent', accent);
    root.setProperty('color-scheme', luminance(background) < DARK_LUMINANCE ? 'dark' : 'light');
}

export function applyDesign(design: string) {
    if (design === 'cozy') document.documentElement.dataset['design'] = design;
    else delete document.documentElement.dataset['design'];
}

export function useTheme() {
    const saved = settings.theme ?? THEMES[0];

    async function choose({ background, accent }: Theme) {
        applyTheme({ background, accent });
        await saveSettings({ theme: { background, accent } });
    }

    async function chooseDesign(design: string) {
        applyDesign(design);
        await saveSettings({ design });
    }

    return {
        saved: { background: saved.background, accent: saved.accent },
        savedDesign: settings.design ?? DESIGNS[0],
        choose,
        chooseDesign,
        chooseIcons: (icons: string) => saveSettings({ icons }),
    };
}
