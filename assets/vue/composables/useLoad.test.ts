import { effectScope, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { failedLoads, pageLoads, sectionLoads, sharedLoads, useRequest } from './useLoad.ts';

vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));

const down = () => Promise.reject(new Error('down'));

describe('useRequest', () => {
    beforeEach(() => [pageLoads, sectionLoads, sharedLoads].forEach((loads) => loads.clear()));

    it('says a failure only while the content is unknown', async () => {
        const data = ref<string | null>(null);
        const load = effectScope().run(() => useRequest(down, () => data.value !== null));
        await load?.retry();
        expect(load?.failure).toBe('down');

        data.value = 'arrived by another route';
        expect(load?.failure).toBeNull();
    });

    it('leaves sections to themselves until the shared data fails, then gathers them', async () => {
        const scope = effectScope();
        const [shared, page, section] = [sharedLoads, pageLoads, sectionLoads].map((loads) => scope.run(() => useRequest(down, () => false, loads)));
        await page?.retry();
        await section?.retry();
        expect(failedLoads()).toEqual([page]);

        await shared?.retry();
        expect(failedLoads()).toEqual([shared, page, section]);

        scope.stop();
        expect(failedLoads()).toEqual([]);
    });
});
