const DEFAULT = { value: 'en', label: 'English', intl: 'en-GB' };

export const LANGUAGES = [
    DEFAULT,
    { value: 'fr', label: 'Français', intl: 'fr-FR' },
];

export function currentLanguage(): string {
    const language = document.body?.dataset['locale'];
    return LANGUAGES.find((known) => known.value === language)?.value ?? DEFAULT.value;
}

export function intlLocale() {
    return (LANGUAGES.find((known) => known.value === currentLanguage()) ?? DEFAULT).intl;
}
