import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('./fr/', import.meta.url);
const keys = (object, prefix = '') => Object.entries(object).flatMap(([key, value]) => (value && typeof value === 'object' ? keys(value, `${prefix}${key}.`) : [`${prefix}${key}`]));

describe('French translations', () => {
    it.each(readdirSync(dir))('%s uses the typographic apostrophe', (file) => {
        expect(readFileSync(new URL(file, dir), 'utf8')).not.toMatch(/\p{L}'\p{L}/u);
    });

    it.each(readdirSync(dir))('%s has no double-encoded character', (file) => {
        expect(readFileSync(new URL(file, dir), 'utf8')).not.toMatch(/[\u0080-\u009f]/u);
    });

    it.each(readdirSync(dir))('%s has the same keys as English', (file) => {
        const read = (base) => keys(JSON.parse(readFileSync(new URL(file, base), 'utf8'))).sort();
        expect(read(dir)).toEqual(read(new URL('../en/', dir)));
    });
});
