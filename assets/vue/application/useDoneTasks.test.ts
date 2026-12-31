import { effectScope } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeServer } from './fakeServer.ts';

vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));

const period = (date: string, older: string | null) => ({ days: [{ date, tasks: [] }], older });

async function open() {
    vi.stubGlobal('document', { createElement: () => ({}), getElementById: () => null });
    const server = fakeServer();
    const { useDoneTasks } = await import('./useDoneTasks.ts');
    const { useApi } = await import('../infrastructure/useApi.ts');
    const { useToast } = await import('./useToast.ts');
    const done = effectScope().run(useDoneTasks);
    if (!done) throw new Error('no done tasks');
    (await server.next('GET /api/tasks/done')).answer(200, period('2026-03-01', '2026-02-01'));
    await vi.waitFor(() => expect(done.first.value).not.toBeNull());
    const dates = () => done.days.value.map(({ date }) => date);

    return { server, dates, refresh: useApi().refreshAll, toasts: () => useToast().toasts.map(({ type }) => type), ...done };
}

describe('useDoneTasks', () => {
    beforeEach(() => vi.resetModules());

    it('adds the older days below, and a refresh keeps every period', async () => {
        const { server, dates, older, loadingOlder, showOlder, refresh } = await open();

        const shown = showOlder();
        expect(loadingOlder.value).toBe(true);
        (await server.next('GET /api/tasks/done?before=2026-02-01')).answer(200, period('2026-01-15', null));
        await shown;
        expect(dates()).toEqual(['2026-03-01', '2026-01-15']);
        expect(older.value).toBeNull();
        expect(loadingOlder.value).toBe(false);

        const refreshed = refresh();
        (await server.next('GET /api/tasks/done')).answer(200, period('2026-03-02', '2026-02-01'));
        (await server.next('GET /api/tasks/done?before=2026-02-01')).answer(200, period('2026-01-16', null));
        await refreshed;
        expect(dates()).toEqual(['2026-03-02', '2026-01-16']);
    });

    it('keeps the days and asks for the same period again after a failure', async () => {
        const { server, dates, showOlder, toasts } = await open();

        const failed = showOlder();
        (await server.next('GET /api/tasks/done?before=2026-02-01')).answer(500);
        await failed;
        expect(toasts()).toEqual(['error']);
        expect(dates()).toEqual(['2026-03-01']);

        void showOlder();
        await expect(server.next('GET /api/tasks/done?before=2026-02-01')).resolves.toBeDefined();
    });
});
