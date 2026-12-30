import { effectScope } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => {
    Object.assign(globalThis, { document: { createElement: () => ({}), getElementById: () => null } });

    return { load: vi.fn(async () => {}), put: vi.fn(), del: vi.fn(), post: vi.fn(), refreshAll: vi.fn() };
});

vi.mock('../infrastructure/useApi.ts', () => ({ useApi: () => api }));
vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));

import { useCelebration } from './useCelebration.ts';
import { useGreenhouse } from './useGreenhouse.ts';
import { useToast } from './useToast.ts';

const open = () => {
    const scope = effectScope();
    const greenhouse = scope.run(useGreenhouse);
    if (!greenhouse) throw new Error('no greenhouse');

    return { scope, ...greenhouse };
};
const toasts = () => useToast().toasts.map(({ type, message }) => ({ type, message }));
const held = () => useCelebration().state.revealing;

describe('useGreenhouse', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useToast().toasts.splice(0);
    });

    it('plants, says it and stops being busy', async () => {
        api.put.mockResolvedValueOnce({});
        const { plant, busy } = open();

        const done = plant(2, 'moss');
        expect(busy.value).toBe(true);

        expect(await done).toBe(true);
        expect(busy.value).toBe(false);
        expect(api.put).toHaveBeenCalledWith('/api/greenhouse/pots/2', { species: 'moss' });
        expect(toasts()).toEqual([{ type: 'success', message: 'greenhouse.plant.done' }]);
    });

    it('reports a refused planting as failed and refreshes nothing else', async () => {
        api.put.mockRejectedValueOnce(new Error('Taken'));
        const { plant, busy } = open();

        expect(await plant(2, 'moss')).toBe(false);
        expect(busy.value).toBe(false);
        expect(toasts()).toEqual([{ type: 'error', message: 'Taken' }]);
        expect(api.refreshAll).not.toHaveBeenCalled();
    });

    it('says a refused upgrade, then refreshes every load before it ends', async () => {
        api.post.mockRejectedValueOnce(new Error('Not enough dew'));
        let toastsAtRefresh: unknown;
        let refreshed!: () => void;
        api.refreshAll.mockImplementationOnce(() => {
            toastsAtRefresh = toasts();

            return new Promise<void>((resolve) => { refreshed = resolve; });
        });
        const { upgrade, busy } = open();
        let ended = false;

        const done = upgrade('misters', 2).then(() => { ended = true; });
        await vi.waitFor(() => expect(api.refreshAll).toHaveBeenCalledOnce());
        expect(toastsAtRefresh).toEqual([{ type: 'error', message: 'Not enough dew' }]);
        expect(busy.value).toBe(false);
        expect(ended).toBe(false);

        refreshed();
        await done;
    });

    it('holds the achievements while the found species is to be shown', async () => {
        const expedition = { species: { slug: 'moss', rarity: 'common' }, nextCost: 10 };
        api.post.mockResolvedValueOnce(expedition);
        const { launch, found, busy, releaseAchievements } = open();

        await launch();

        expect(found.value).toEqual(expedition);
        expect(busy.value).toBe(false);
        expect(held()).toBe(true);
        releaseAchievements();
        expect(held()).toBe(false);
    });

    it('releases them when the expedition fails or the page is left', async () => {
        api.post.mockRejectedValueOnce(new Error('Refused')).mockResolvedValueOnce({});
        const { launch, found, busy, scope } = open();

        await launch();
        expect(found.value).toBeNull();
        expect(busy.value).toBe(false);
        expect(held()).toBe(false);

        await launch();
        expect(held()).toBe(true);
        scope.stop();
        expect(held()).toBe(false);
    });
});
