import { createI18n, type LocaleMessageDictionary, type VueMessageType } from 'vue-i18n';
import type { Translate } from '../domain/tasks/task.ts';
import { currentLanguage } from './locale.ts';

export type CountTranslate = Translate & ((key: string, named: Record<string, unknown>, count: number) => string);

const files = import.meta.glob<LocaleMessageDictionary<VueMessageType>>('./*/*.json', { eager: true, import: 'default' });

const messages: Record<string, Record<string, LocaleMessageDictionary<VueMessageType>>> = {};
for (const [path, content] of Object.entries(files)) {
    const [, language, namespace] = path.match(/^\.\/([a-z]{2})\/([a-zA-Z-]+)\.json$/) ?? [];
    if (!language || !namespace) throw new Error(`Not a message file: ${path}`);
    messages[language] = { ...messages[language], [namespace]: content };
}

const twoFormsCountingZeroAsOne = (choice: number, choicesLength: number) => {
    if (choicesLength === 3) return Math.min(choice, 2);
    return choice <= 1 ? 0 : 1;
};

export const i18n = createI18n({
    legacy: false,
    locale: currentLanguage(),
    fallbackLocale: 'en',
    messages,
    pluralRules: { fr: twoFormsCountingZeroAsOne },
});

export const t: CountTranslate = i18n.global.t;
