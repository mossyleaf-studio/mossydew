import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('./fr/', import.meta.url);
const keys = (object: object, prefix = ''): string[] => Object.entries(object).flatMap(([key, value]) => (value && typeof value === 'object' ? keys(value, `${prefix}${key}.`) : [`${prefix}${key}`]));

const INFORMAL = /(?<!\p{L})(?:tu|te|toi|ton|ta|tes)(?!\p{L})|(?<!\p{L})t’(?=\p{L})|(?:^|[.!?,]\s*|(?<!\p{L})(?:ou|puis)\s+)(?:vérifie|commence|écris|réessaie)(?!\p{L})/iu;
const strings = (value: string | object): string[] => (typeof value === 'string' ? [value] : Object.values(value).flatMap(strings));

describe('French translations', () => {
    it.each(readdirSync(dir))('%s uses the typographic apostrophe', (file) => {
        expect(readFileSync(new URL(file, dir), 'utf8')).not.toMatch(/\p{L}'\p{L}/u);
    });

    it.each(readdirSync(dir))('%s has no double-encoded character', (file) => {
        expect(readFileSync(new URL(file, dir), 'utf8')).not.toMatch(/[\u0080-\u009f]/u);
    });

    it.each(readdirSync(dir))('%s addresses the user as vous', (file) => {
        expect(strings(JSON.parse(readFileSync(new URL(file, dir), 'utf8'))).filter((text) => INFORMAL.test(text))).toEqual([]);
    });

    it.each([
        'Ou écris le tien',
        'C’est largement assez. Commence par le premier.',
        'Juste 5 minutes, ensuite tu peux arrêter',
        'Juste 5 minutes, ensuite tu peux arrêter.',
        'Pas besoin de te sentir à l’aise pour commencer. Un premier pas maladroit compte quand même.',
        'Vérifie la connexion, puis réessaie.',
    ])('rejects the informal %s', (text) => {
        expect(text).toMatch(INFORMAL);
    });

    it.each([
        'Fixe quand votre journée commence et se termine, pour Aujourd’hui, les séries et les échéances.',
        'Le nom de la victime commence par V, et aucun autre.',
        'Ajoute chaque année un nouvel étage plumeux, empilé comme un escalier sur le sol des forêts du Nord.',
        'Ou écrivez le vôtre',
        'Vérifiez la connexion, puis réessayez.',
    ])('accepts %s', (text) => {
        expect(text).not.toMatch(INFORMAL);
    });

    it.each(readdirSync(dir))('%s has the same keys as English', (file) => {
        const read = (base: URL) => keys(JSON.parse(readFileSync(new URL(file, base), 'utf8'))).sort();
        expect(read(dir)).toEqual(read(new URL('../en/', dir)));
    });
});
