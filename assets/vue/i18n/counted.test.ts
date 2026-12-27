import { describe, expect, it, vi } from 'vitest';
import { progressChoice } from './progressChoice.ts';

vi.mock('./locale.ts', () => ({ currentLanguage: () => 'en' }));

import { i18n } from './index.ts';
type Named = Record<string, unknown>;
const render = (locale: string, key: string, named: Named, choice: number) => {
    i18n.global.locale.value = locale;
    return i18n.global.t(key, named, choice);
};
const counts = [0, 1, 2];
const at = (key: string, named: (n: number) => Named, choice = (n: number) => n) => (locale: string) => counts.map((n) => render(locale, key, named(n), choice(n)));
const progress = (key: string, named: (done: number, total: number) => Named, total: number) => at(key, (done) => named(done, total), (done) => progressChoice(done, total));
const sentence = ' Chaque niveau franchi en ajoute une, tirée au hasard.';
const drawn = ' Each level you cross adds one, drawn at random.';

describe('counted texts at 0, 1 and 2', () => {
    it.each([
        ['herbarium.collected', at('herbarium.collected', (collected) => ({ collected, total: 48 })),
            ['0 of 48 mosses', '1 of 48 mosses', '2 of 48 mosses'],
            ['0 mousse sur 48', '1 mousse sur 48', '2 mousses sur 48']],
        ['herbarium.subtitle', at('herbarium.subtitle', (collected) => ({ collected, total: 48 })),
            counts.map((n) => `${n} of 48 mosses collected.${drawn}`),
            [`0 mousse récoltée sur 48.${sentence}`, `1 mousse récoltée sur 48.${sentence}`, `2 mousses récoltées sur 48.${sentence}`]],
        ['achievements.progress', at('achievements.progress', (unlocked) => ({ unlocked, total: 9 })),
            ['0 of 9 unlocked', '1 of 9 unlocked', '2 of 9 unlocked'],
            ['0 sur 9 débloqué', '1 sur 9 débloqué', '2 sur 9 débloqués']],
        ['friends.streak', at('friends.streak', (days) => ({ days })),
            ['0-day streak', '1-day streak', '2-day streak'],
            ['Série de 0 jour', 'Série de 1 jour', 'Série de 2 jours']],
        ['friends.species', at('friends.species', (count) => ({ count })),
            ['0 species', '1 species', '2 species'],
            ['0 espèce', '1 espèce', '2 espèces']],
        ['greenhouse.subtitle', at('greenhouse.subtitle', (n) => ({ level: 1, pots: '2 pots', yield: n })),
            counts.map((n) => `Glasshouse level 1 · 2 pots · ${n} dew yield per task`),
            ['Verrière niveau 1 · 2 pots · rendement de 0 goutte par tâche', 'Verrière niveau 1 · 2 pots · rendement de 1 goutte par tâche', 'Verrière niveau 1 · 2 pots · rendement de 2 gouttes par tâche']],
        ['greenhouse.resources.gathered', at('greenhouse.resources.gathered', (gathered) => ({ gathered })),
            counts.map((n) => `Spend it on facilities and field trips · ${n} gathered in all`),
            ['0 récoltée', '1 récoltée', '2 récoltées'].map((end) => `À dépenser en installations et sorties · ${end} en tout`)],
    ])('%s', (_key, texts, en, fr) => {
        expect(texts('en')).toEqual(en);
        expect(texts('fr')).toEqual(fr);
    });

    it('greenhouse.sources.note agrees with the yield', () => {
        const texts = at('greenhouse.sources.note', (n) => ({ yield: n, multiplier: 2 }));
        expect(texts('en').map((text) => text.match(/\((.*?) now\)/)![1])).toEqual(counts.map((n) => `${n} dew per task`));
        expect(texts('fr').map((text) => text.match(/\((.*?) en ce moment\)/)![1])).toEqual(['0 goutte par tâche', '1 goutte par tâche', '2 gouttes par tâche']);
    });

    it.each([
        ['tasks.subtasks.progress', 1, ['0 of 1 subtask done', '1 of 1 subtask done'], ['0 sous-tâche faite sur 1', '1 sous-tâche faite sur 1']],
        ['tasks.subtasks.progress', 2, ['0 of 2 subtasks done', '1 of 2 subtasks done', '2 of 2 subtasks done'], ['0 sous-tâche faite sur 2', '1 sous-tâche faite sur 2', '2 sous-tâches faites sur 2']],
        ['focus.next.progress', 1, ['0 / 1 step done', '1 / 1 step done'], ['0 / 1 étape faite', '1 / 1 étape faite']],
        ['focus.next.progress', 2, ['0 / 2 steps done', '1 / 2 steps done', '2 / 2 steps done'], ['0 / 2 étape faite', '1 / 2 étape faite', '2 / 2 étapes faites']],
        ['friends.goals.progress', 1, ['0 of 1 task', '1 of 1 task'], ['0 tâche sur 1', '1 tâche sur 1']],
        ['friends.goals.progress', 10, ['0 of 10 tasks', '1 of 10 tasks', '2 of 10 tasks'], ['0 tâche sur 10', '1 tâche sur 10', '2 tâches sur 10']],
    ])('%s out of %i', (key, total, en, fr) => {
        const named = key === 'friends.goals.progress' ? (done: number) => ({ total: done, target: total }) : (done: number) => ({ done, total });
        const texts = progress(key, named, total);
        expect(texts('en').slice(0, en.length)).toEqual(en);
        expect(texts('fr').slice(0, fr.length)).toEqual(fr);
    });
});
