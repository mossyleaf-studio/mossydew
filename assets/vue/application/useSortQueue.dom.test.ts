import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, type Ref } from 'vue';
import { useSortQueue } from './useSortQueue.ts';

const { loadInbox, reloadInbox } = vi.hoisted(() => ({
    loadInbox: vi.fn<(target: Ref<unknown>) => Promise<void>>(),
    reloadInbox: vi.fn<() => Promise<void>>(),
}));

vi.mock('../infrastructure/api/tasks.ts', () => ({ loadInbox, reloadInbox }));

const flushPromises = () => new Promise((resolve) => setTimeout(resolve));

describe('useSortQueue', () => {
    beforeEach(() => {
        loadInbox.mockReset().mockImplementation(async (target) => { target.value = []; });
        reloadInbox.mockReset();
    });

    it.each(['resolve', 'reject'] as const)('builds the queue once the second read ends (%s)', async (end) => {
        const second = Promise.withResolvers<void>();
        reloadInbox.mockReturnValue(second.promise);
        const queue = effectScope().run(() => useSortQueue());
        await flushPromises();

        expect(loadInbox).toHaveBeenCalledOnce();
        expect(reloadInbox).toHaveBeenCalledOnce();
        expect(queue?.value).toBeNull();

        second[end]();
        await flushPromises();

        expect(queue?.value).toEqual([]);
    });
});
