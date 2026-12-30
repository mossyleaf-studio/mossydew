import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import en from '../../i18n/en/today.json';
import fr from '../../i18n/fr/today.json';
import { isEvening, wrapUp } from './wrapUp.ts';
import type { Task } from './task.ts';

const TODAY = '2026-10-06';
const task = (id: string, plannedOn: string | null, dueOn: string | null = null, extra: Partial<Task> = {}) => ({ id, plannedOn, dueOn, done: false, ...extra } satisfies Partial<Task>);
const tr = (locale: 'en' | 'fr') => {
    const { global } = createI18n({ legacy: false, locale, messages: JSON.parse(JSON.stringify({ en: { today: en }, fr: { today: fr } })) });
    return (key: string, plural: number): string => global.t(key, plural);
};
const ids = (tasks: { id: string }[]) => tasks.map((entry) => entry.id);

describe('wrapUp', () => {
    it.each([
        ['planned today, no deadline', task('a', TODAY), true, 0],
        ['planned today, due tomorrow', task('a', TODAY, '2026-10-07'), true, 0],
        ['planned today, done', task('a', TODAY, null, { done: true }), false, 0],
        ['planned today, due today', task('a', TODAY, TODAY), false, 1],
        ['planned today, deadline past', task('a', TODAY, '2026-10-03'), false, 1],
        ['planned yesterday', task('a', '2026-10-05'), false, 0],
        ['planned tomorrow', task('a', '2026-10-07'), false, 0],
        ['unplanned, due today', task('a', null, TODAY), false, 1],
    ])('%s', (_name, entry, moves, due) => {
        expect(wrapUp([entry], TODAY)).toEqual({ move: moves ? [entry] : [], due });
    });

    it('keeps the list order', () => {
        const tasks = [task('c', TODAY), task('a', TODAY), task('b', TODAY)];
        expect(ids(wrapUp(tasks, TODAY).move)).toEqual(['c', 'a', 'b']);
    });

    it('leaves out the rows held as done', () => {
        const tasks = [task('t1', TODAY), task('t2', TODAY), task('t3', TODAY, TODAY)];
        expect(wrapUp(tasks, TODAY, new Set(['t1', 't3']))).toEqual({ move: [tasks[1]], due: 0 });
    });
});

describe('isEvening', () => {
    it.each([
        ['2026-12-07T15:59:00Z', false],
        ['2026-12-07T16:00:00Z', true],
        ['2026-12-07T22:59:00Z', true],
        ['2026-12-07T23:00:00Z', false],
    ])('%s in Paris', (at, evening) => {
        expect(isEvening(new Date(at), 'Europe/Paris')).toBe(evening);
    });

    it('follows the zone, not the machine', () => {
        const at = new Date('2026-12-07T16:30:00Z');
        expect(isEvening(at, 'Europe/Paris')).toBe(true);
        expect(isEvening(at, 'UTC')).toBe(false);
    });
});

describe('wrap up copy', () => {
    it('reads the toast in English and French', () => {
        const toast = (t: ReturnType<typeof tr>) => `${t('today.wrapUp.done', 4)} ${t('today.wrapUp.stayed', 1)}`;
        expect(toast(tr('en'))).toBe('Day wrapped up: 4 tasks moved to tomorrow. 1 due task stays on today.');
        expect(toast(tr('fr'))).toBe('Journée bouclée : 4 tâches passées à demain. 1 tâche à échéance reste pour aujourd’hui.');
        expect(tr('fr')('today.wrapUp.hint', 1)).toBe('1 tâche passe à demain.');
    });

    it('has the same keys in both languages', () => {
        expect(Object.keys(fr.wrapUp)).toEqual(Object.keys(en.wrapUp));
    });
});
