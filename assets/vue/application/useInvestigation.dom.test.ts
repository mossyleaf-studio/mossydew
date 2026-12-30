import { createApp, nextTick, type Ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useInvestigation } from './useInvestigation.ts';
import type { CaseView, Mystery } from '../domain/mysteries/investigation.ts';

const api = vi.hoisted(() => ({ load: vi.fn(), post: vi.fn(), put: vi.fn() }));

vi.mock('../infrastructure/useApi.ts', () => ({ useApi: () => api }));
vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));

const openCase = (id: string) => ({ id, solved: false, people: ['Ada', 'Bob'], victim: 1, notes: { placements: [null, null], crosses: [] } }) as unknown as CaseView;

let target: Ref<Mystery | null>;
let app: ReturnType<typeof createApp>;

function mount() {
    let page!: ReturnType<typeof useInvestigation>;
    app = createApp({ setup: () => { page = useInvestigation(); return () => null; } });
    app.mount(document.createElement('div'));
    return page;
}

function hideTab() {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
}

describe('useInvestigation', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        api.load.mockImplementation((_url: string, followed: Ref<Mystery | null>) => {
            target = followed;
            followed.value = { investigation: openCase('a'), solved: 0 };
            return Promise.resolve();
        });
        api.post.mockResolvedValue({});
        api.put.mockResolvedValue({});
    });

    afterEach(() => vi.restoreAllMocks());

    it('accuses only once the notes being saved are saved', async () => {
        let saved!: () => void;
        api.put.mockImplementation(() => new Promise<void>((resolve) => { saved = resolve; }));
        const page = mount();
        page.mark(0, 0);
        page.murderer.value = 0;

        const accused = page.accuse();
        await nextTick();
        expect(api.put).toHaveBeenCalledTimes(1);
        expect(api.post).not.toHaveBeenCalled();

        saved();
        await accused;
        expect(api.post).toHaveBeenCalledWith('/api/mystery/investigations/a/accusation', { placements: [0, null], murderer: 0 });
        expect(page.accusing.value).toBe(false);
        app.unmount();
    });

    it('still accuses when saving the notes fails', async () => {
        api.put.mockRejectedValue(new Error('down'));
        const page = mount();
        page.mark(0, 0);
        page.murderer.value = 0;

        await page.accuse();

        expect(api.post).toHaveBeenCalledTimes(1);
        app.unmount();
    });

    it('sends nothing when the case is replaced while the notes settle', async () => {
        const page = mount();
        page.mark(0, 0);
        page.murderer.value = 0;

        const accused = page.accuse();
        target.value = { investigation: openCase('b'), solved: 1 };
        await accused;

        expect(api.post).not.toHaveBeenCalled();
        expect(page.accusing.value).toBe(false);
        app.unmount();
    });

    it('sends the notes when the tab is hidden, until the page is left', () => {
        const removed = vi.spyOn(document, 'removeEventListener');
        const page = mount();
        page.mark(0, 0);

        hideTab();
        expect(api.put).toHaveBeenCalledWith('/api/mystery/investigations/a/notes', { placements: [0, null], crosses: [] });

        app.unmount();
        expect(removed).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
    });
});
