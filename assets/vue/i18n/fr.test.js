import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('./fr/', import.meta.url);

describe('French translations', () => {
    it.each(readdirSync(dir))('%s uses the typographic apostrophe', (file) => {
        expect(readFileSync(new URL(file, dir), 'utf8')).not.toMatch(/\p{L}'\p{L}/u);
    });
});
