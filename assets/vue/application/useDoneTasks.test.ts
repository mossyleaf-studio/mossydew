import { effectScope } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { settled, stubServer } from './stubServer.ts';

vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));

const period = (date: string, older: string | null) => ({ days: [{ date, tasks: [] }], older });

async function open() {
    const server = stubServer();
    const { useDoneTasks } = await import('./useDoneTasks.ts');
    const { useApi } = await import('../infrastructure/useApi.ts');
    const { useToast } = await import('./useToast.ts');
    const done = effectScope().run(useDoneTasks);
    if (!done) throw new Error('no done tasks');
    await server.last().answer(period('2026-03-01', '2026-02-01'));
    const dates = () => done.days.value.map(({ date }) => date);

    return { server, dates, refresh: useApi().refreshAll, toasts: () => useToast().toasts.map(({ type }) => type), ...done };
}

describe('useDoneTasks', () => {
    beforeEach(() => vi.resetModules());

    it('adds the older days below, and a refresh keeps every period', async () => {
        const { server, dates, older, loadingOlder, showOlder, refresh } = await open();

        const shown = showOlder();
        expect(loadingOlder.value).toBe(true);
        await server.last().answer(period('2026-01-15', null));
        await shown;
        expect(dates()).toEqual(['2026-03-01', '2026-01-15']);
        expect(older.value).toBeNull();
        expect(loadingOlder.value).toBe(false);

        const refreshed = refresh();
        await settled();
        expect(server.calls().slice(2)).toEqual(['GET /api/tasks/done', 'GET /api/tasks/done?before=2026-02-01']);
        await server.at(2).answer(period('2026-03-02', '2026-02-01'));
        await server.at(3).answer(period('2026-01-16', null));
        await refreshed;
        expect(dates()).toEqual(['2026-03-02', '2026-01-16']);
    });

    it('keeps the days and asks for the same period again after a failure', async () => {
        const { server, dates, showOlder, toasts } = await open();

        const failed = showOlder();
        await server.last().answer({}, 500);
        await failed;
        expect(toasts()).toEqual(['error']);
        expect(dates()).toEqual(['2026-03-01']);

        void showOlder();
        expect(server.calls().slice(1)).toEqual(['GET /api/tasks/done?before=2026-02-01', 'GET /api/tasks/done?before=2026-02-01']);
    });
});
