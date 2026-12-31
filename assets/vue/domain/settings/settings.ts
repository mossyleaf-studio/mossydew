import type { Theme } from './theme.ts';

export interface Settings {
    timezone: string;
    language: 'en' | 'fr' | null;
    theme: Theme | null;
    design: string;
    icons: string;
    mysteries: boolean;
    adhdMode: boolean;
}
