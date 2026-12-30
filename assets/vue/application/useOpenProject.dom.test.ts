import { effectScope, nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeServer } from './fakeServer.ts';

vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));

const project = (id: string) => ({ id, name: id, color: 'moss', openTasks: 1 });
const task = (id: string) => ({ id, done: false });
const LIST = 'GET /api/projects';
const tasksOf = (id: string) => `GET /api/projects/${id}/tasks`;
const settled = () => new Promise((resolve) => setTimeout(resolve));

async function start(listed: string[], opened = 'a') {
    vi.resetModules();
    const server = fakeServer();
    const { useProjects } = await import('./useProjects.ts');
    const { useOpenProject } = await import('./useOpenProject.ts');
    const { useToast } = await import('./useToast.ts');
    const scope = effectScope();
    const loading = scope.run(() => useProjects())!.load();
    (await server.next(LIST)).answer(200, listed.map(project));
    await loading;
    const id = ref(opened);
    const page = scope.run(() => useOpenProject(() => id.value))!;
    const toasts = () => useToast().toasts.map(({ type, message }) => [type, message]);
    return { server, id, page, toasts };
}

describe('useOpenProject', () => {
    beforeEach(() => vi.unstubAllGlobals());

    it.each([['holds it', ['b'], false], ['does not hold it', [], true]])('says an unlisted project missing only once a new list %s', async (_, listed, missing) => {
        const { server, page } = await start([]);
        const tasks = await server.next(tasksOf('a'));
        const list = await server.next(LIST);
        tasks.answer(200, []);
        await settled();
        expect(page.missing.value).toBe(false);

        list.answer(200, missing ? [] : [project('a'), ...listed.map(project)]);
        await settled();
        expect(page.missing.value).toBe(missing);
        expect(page.project.value?.id).toBe(missing ? undefined : 'a');
    });

    it('says an unlisted project missing when its tasks answer 404', async () => {
        const { server, page } = await start([]);
        (await server.next(tasksOf('a'))).answer(404);
        await settled();
        expect(page.missing.value).toBe(true);
    });

    it.each([['never visited', false], ['visited before', true]])('says a listed project missing when its tasks answer 404, %s', async (_, visited) => {
        const { server, id, page } = await start(['a', 'b']);
        if (visited) {
            (await server.next(tasksOf('a'))).answer(200, []);
            await settled();
            id.value = 'b';
            (await server.next(tasksOf('b'))).answer(200, []);
            await settled();
            id.value = 'a';
        }
        (await server.next(tasksOf('a'))).answer(404);
        await settled();
        expect(page.missing.value).toBe(true);
    });

    it.each([['a server error', 500, 'Boom'], ['no answer', 0, 'common.error']])('says why an unlisted project is not available after %s, then retries', async (_, status, reason) => {
        const { server, page } = await start([]);
        (await server.next(tasksOf('a'))).answer(200, []);
        (await server.next(LIST)).answer(status, { detail: 'Boom' });
        await settled();
        expect(page.failure.value).toBe(reason);
        expect(page.missing.value).toBe(false);

        const retrying = page.retry();
        expect(page.retrying.value).toBe(true);
        (await server.next(tasksOf('a'))).answer(200, [task('1')]);
        (await server.next(LIST)).answer(200, [project('a')]);
        await retrying;
        expect(page.retrying.value).toBe(false);
        expect(page.failure.value).toBeNull();
        expect(page.project.value?.id).toBe('a');
    });

    it.each([['its tasks', 200], ['a 404', 404], ['a server error', 500]])('ignores %s answered late for the project left', async (_, status) => {
        const { server, id, page, toasts } = await start(['b']);
        const tasks = await server.next(tasksOf('a'));
        const list = await server.next(LIST);
        id.value = 'b';
        await nextTick();
        const next = await server.next(tasksOf('b'));

        tasks.answer(status, [task('1')]);
        list.answer(status, [project('b')]);
        await settled();
        expect([page.missing.value, page.failure.value, page.tasks.value]).toEqual([false, null, null]);

        next.answer(200, [task('2')]);
        await settled();
        expect(page.tasks.value).toEqual([task('2')]);
        expect(toasts()).toEqual([]);
    });

    it('stays on the project with a toast when its deletion fails', async () => {
        const { server, page, toasts } = await start(['a']);
        (await server.next(tasksOf('a'))).answer(200, []);
        const removal = page.remove();
        (await server.next('DELETE /api/projects/a')).answer(500, { detail: 'Boom' });

        expect(await removal).toBe(false);
        expect(page.missing.value).toBe(false);
        expect(page.project.value?.id).toBe('a');
        expect(toasts()).toEqual([['error', 'Boom']]);
    });
});
