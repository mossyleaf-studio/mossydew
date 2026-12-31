import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { fakeServer } from './fakeServer.ts';

const RAIL = '/api/player';
const PAGE = '/api/herbarium';
const WRITE = 'POST /api/greenhouse/expeditions';

describe('useApi data watched during a write', () => {
    let api: ReturnType<typeof import('../infrastructure/useApi.ts').useApi>;
    let server: ReturnType<typeof fakeServer>;
    let page: { value: unknown };
    let scope: ReturnType<typeof effectScope>;

    beforeEach(async () => {
        vi.resetModules();
        server = fakeServer();
        vi.stubGlobal('document', { getElementById: () => null });
        api = (await import('../infrastructure/useApi.ts')).useApi();
        const rail = { value: null };
        const loading = api.load(RAIL, rail);
        (await server.next(`GET ${RAIL}`)).answer(200, 'p1');
        await loading;
        page = { value: null };
        scope = effectScope();
    });

    const write = () => api.post('/api/greenhouse/expeditions');

    async function open() {
        const loading = scope.run(() => api.load(PAGE, page));
        (await server.next(`GET ${PAGE}`)).answer(200, 'old');
        await loading;
    }

    it('requests it again without delaying the write, and not what the answer carries', async () => {
        const written = write();
        const call = await server.next(WRITE);
        await open();
        call.refresh(RAIL, 'p2');
        await written;

        const extra = await server.next(`GET ${PAGE}`);
        expect(server.waiting()).toBe(0);
        extra.answer(200, 'new');
        await vi.waitFor(() => expect(page.value).toBe('new'));
    });

    it('does not request what nobody watches any more', async () => {
        const written = write();
        const call = await server.next(WRITE);
        await open();
        scope.stop();
        call.refresh(RAIL, 'p2');
        await written;

        expect(server.waiting()).toBe(0);
    });

    it('repeats a first read still running, one at a time', async () => {
        const written = write();
        const call = await server.next(WRITE);
        const loading = scope.run(() => api.load(PAGE, page));
        const first = await server.next(`GET ${PAGE}`);
        call.refresh(RAIL, 'p2');
        await written;
        expect(server.waiting()).toBe(0);

        first.answer(200, 'old');
        const second = await server.next(`GET ${PAGE}`);
        expect(page.value).toBeNull();
        second.answer(200, 'new');
        await loading;
        expect(page.value).toBe('new');
    });

    it('keeps the page and the success when the extra request fails', async () => {
        const written = write();
        const call = await server.next(WRITE);
        await open();
        call.refresh(RAIL, 'p2');
        await expect(written).resolves.toBeNull();

        (await server.next(`GET ${PAGE}`)).answer(500);
        await new Promise((resolve) => { setTimeout(resolve); });
        expect(page.value).toBe('old');
    });

    it.each([422, 0])('requests nothing when the write gets status %i', async (status) => {
        const written = write();
        const call = await server.next(WRITE);
        await open();
        call.answer(status);

        await expect(written).rejects.toMatchObject({ status });
        expect(server.waiting()).toBe(0);
    });
});
