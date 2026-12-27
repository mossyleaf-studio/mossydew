export const LANGUAGES = [
    { value: 'en', label: 'English', intl: 'en-GB' },
    { value: 'fr', label: 'Français', intl: 'fr-FR' },
];

const DEFAULT_LANGUAGE = 'en';

export function currentLanguage(): string {
    const language = document.body?.dataset['locale'];
    return LANGUAGES.find((known) => known.value === language)?.value ?? DEFAULT_LANGUAGE;
}

export function intlLocale() {
    return LANGUAGES.find((known) => known.value === currentLanguage())!.intl;
}
