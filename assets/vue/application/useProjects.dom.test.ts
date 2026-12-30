import { effectScope } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeServer } from './fakeServer.ts';

vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));

const project = (id: string, name = id) => ({ id, name, color: 'moss', openTasks: 0 });
const saved = [project('a'), project('b'), project('c')];

async function start() {
    vi.resetModules();
    const server = fakeServer();
    const { useProjects } = await import('./useProjects.ts');
    const { useToast } = await import('./useToast.ts');
    const projects = effectScope().run(() => useProjects())!;
    const loading = projects.load();
    (await server.next('GET /api/projects')).answer(200, saved);
    await loading;
    const shown = () => projects.projects.value.map(({ name }) => name).join();
    const toasts = () => useToast().toasts.map(({ type, message }) => [type, message]);
    return { server, projects, shown, toasts };
}

describe('useProjects, the order of the list', () => {
    beforeEach(() => vi.unstubAllGlobals());

    it('saves one order at a time and sends the last one, skipping those in between', async () => {
        const { server, projects, shown } = await start();
        const saving = projects.reorder(['b', 'a', 'c']);
        void projects.reorder(['b', 'c', 'a']);
        void projects.reorder(['c', 'b', 'a']);
        const first = await server.next('PUT /api/projects/order');
        expect(server.waiting()).toBe(0);

        first.refresh('/api/projects', [project('b'), project('a'), project('c')]);
        const last = await server.next('PUT /api/projects/order');
        expect(last.body).toEqual({ ids: ['c', 'b', 'a'] });
        expect(shown()).toBe('c,b,a');

        last.refresh('/api/projects', [project('c'), project('b'), project('a')]);
        await saving;
        expect(shown()).toBe('c,b,a');
        expect(server.waiting()).toBe(0);
    });

    it('keeps the last order over an older list, which still brings its names and new projects', async () => {
        const { server, projects, shown } = await start();
        const saving = projects.reorder(['c', 'a', 'b']);
        const order = await server.next('PUT /api/projects/order');

        const reloading = projects.reload();
        (await server.next('GET /api/projects')).answer(200, [project('a', 'renamed'), project('d'), project('b'), project('c')]);
        await reloading;
        expect(shown()).toBe('c,renamed,b,d');

        projects.projects.value = [...projects.projects.value].reverse();
        expect(shown()).toBe('d,b,renamed,c');
        void projects.reorder(projects.projects.value.map(({ id }) => id));

        order.answer(204);
        const next = await server.next('PUT /api/projects/order');
        expect(next.body).toEqual({ ids: ['d', 'b', 'a', 'c'] });
        next.answer(204);
        await saving;
        expect(shown()).toBe('d,b,renamed,c');
    });

    it.each([['a refusal', 422], ['no answer', 0]])('returns to the saved order with one toast after %s', async (_, status) => {
        const { server, projects, shown, toasts } = await start();
        const saving = projects.reorder(['c', 'b', 'a']);
        (await server.next('PUT /api/projects/order')).answer(status, { detail: 'No' });
        (await server.next('GET /api/projects')).answer(200, saved);
        await saving;

        expect(shown()).toBe('a,b,c');
        expect(toasts()).toEqual([['error', status ? 'No' : 'common.unreachable']]);
    });

    it('sends the newer order without a toast when the older one fails', async () => {
        const { server, projects, shown, toasts } = await start();
        const saving = projects.reorder(['b', 'a', 'c']);
        void projects.reorder(['c', 'b', 'a']);
        (await server.next('PUT /api/projects/order')).answer(500);
        const next = await server.next('PUT /api/projects/order');
        expect(next.body).toEqual({ ids: ['c', 'b', 'a'] });
        next.answer(204);
        await saving;

        expect(shown()).toBe('c,b,a');
        expect(toasts()).toEqual([]);
    });
});
