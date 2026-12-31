import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>('./**/*.{ts,vue}', { query: '?raw', import: 'default', eager: true });

const STATIC_IMPORT = /^(?:import|export)\s+(?!type\s)(?:[^'";]*?\sfrom\s+)?'([^']+)'/gm;

const resolve = (from: string, to: string) => `./${new URL(to, new URL(from, 'file:///')).pathname.slice(1)}`;

function loadedAtStart(entry: string) {
    const seen = new Set([entry]);
    for (const file of seen) {
        for (const [, target] of sources[file]?.matchAll(STATIC_IMPORT) ?? []) {
            seen.add(target!.startsWith('.') ? resolve(file, target!) : target!);
        }
    }
    return [...seen];
}

describe('what the app downloads before it shows', () => {
    const files = loadedAtStart('./app.ts');

    it('follows the imports from the entry', () => {
        expect(files).toContain('./vue/presentation/pages/TodayPage.vue');
        expect(files).toContain('./vue/presentation/icons.ts');
    });

    it.each(['Achievements', 'Changelog', 'Credits', 'Focus', 'Friends', 'Greenhouse', 'Herbarium', 'Mysteries', 'Settings', 'Stats'])('leaves %s for when it is opened', (page) => {
        const file = `./vue/presentation/pages/${page}Page.vue`;
        expect(Object.keys(sources)).toContain(file);
        expect(files).not.toContain(file);
    });

    it('leaves the Phosphor icons apart', () => {
        expect(Object.keys(sources)).toContain('./vue/presentation/phosphor.ts');
        expect(files).not.toContain('./vue/presentation/phosphor.ts');
        expect(files).not.toContain('@phosphor-icons/vue');
    });
});
