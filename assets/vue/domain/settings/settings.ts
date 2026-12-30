export interface Settings {
    timezone: string;
    language: 'en' | 'fr' | null;
    theme: { background: string; accent: string } | null;
    design: string;
    icons: string;
    mysteries: boolean;
    adhdMode: boolean;
}
