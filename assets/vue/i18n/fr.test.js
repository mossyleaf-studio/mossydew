import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('./fr/', import.meta.url);

describe('French translations', () => {
    it.each(readdirSync(dir))('%s uses the typographic apostrophe', (file) => {
        expect(readFileSync(new URL(file, dir), 'utf8')).not.toMatch(/\p{L}'\p{L}/u);
    });

    it.each(readdirSync(dir))('%s has no double-encoded character', (file) => {
        expect(readFileSync(new URL(file, dir), 'utf8')).not.toMatch(/[\u0080-\u009f]/u);
    });
});
