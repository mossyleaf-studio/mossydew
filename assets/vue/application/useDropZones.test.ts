import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

function memory(initial: Record<string, string> = {}) {
    const data = new Map(Object.entries(initial));
    return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value), data };
}

async function load(storage: object) {
    vi.resetModules();
    vi.stubGlobal('window', { localStorage: storage });
    return (await import('./useDropZones.ts')).dropZones;
}

describe('useDropZones', () => {
    beforeEach(() => vi.unstubAllGlobals());
    afterEach(() => vi.unstubAllGlobals());

    it('is on when nothing was stored', async () => {
        expect((await load(memory())).value).toBe(true);
    });

    it('is on or off as stored', async () => {
        expect((await load(memory({ 'mossydew.dropZones': 'on' }))).value).toBe(true);
        expect((await load(memory({ 'mossydew.dropZones': 'off' }))).value).toBe(false);
    });

    it('remembers a change', async () => {
        const storage = memory();
        const dropZones = await load(storage);

        dropZones.value = false;
        await nextTick();

        expect(storage.data.get('mossydew.dropZones')).toBe('off');
    });

    it('stays on when storage is unavailable', async () => {
        const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
        const dropZones = await load(blocked);

        dropZones.value = false;
        await nextTick();

        expect(dropZones.value).toBe(false);
        expect((await load(blocked)).value).toBe(true);
    });
});
