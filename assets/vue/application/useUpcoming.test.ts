import { effectScope, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { settled, stubServer } from './stubServer.ts';

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));

const task = { id: 'a', title: 'a', done: false, quadrant: null, dueOn: null, plannedOn: '2026-01-05', createdAt: '' };
const week = (first: string, second: string) => ({ today: '2026-01-05', days: [first, second], tasks: [{ ...task, plannedOn: first }] });

async function open() {
    const server = stubServer();
    const { useUpcoming } = await import('./useUpcoming.ts');
    const { useToast } = await import('./useToast.ts');
    const from = ref<string | null>(null);
    const upcoming = effectScope().run(() => useUpcoming(() => from.value));
    if (!upcoming) throw new Error('no upcoming');
    const listed = () => upcoming.columns.value.map(({ tasks }) => tasks.map(({ id }) => id));

    return { server, from, listed, toasts: () => useToast().toasts.map(({ type }) => type), ...upcoming };
}

describe('useUpcoming', () => {
    beforeEach(() => vi.resetModules());

    it.each(['refused', 'unanswered'])('puts a %s drop back on its day and says it', async (kind) => {
        const { server, columns, find, plan, listed, toasts } = await open();
        await server.last().answer(week('2026-01-05', '2026-01-06'));
        const moved = find('a');
        const [first, second] = columns.value;
        if (!moved || !first || !second) throw new Error('not loaded');
        second.tasks = first.tasks.splice(0);

        const done = plan(moved, '2026-01-06');
        expect(listed()).toEqual([[], ['a']]);
        await (kind === 'refused' ? server.last().answer({}, 422) : server.last().drop());
        await done;

        expect(listed()).toEqual([['a'], []]);
        expect(toasts()).toEqual(['error']);
        expect(server.calls()).toEqual(['GET /api/tasks/upcoming', 'POST /api/tasks/a/plan']);
    });

    it.each([[200], [422], [500]])('ignores a late %i about the week left behind', async (status) => {
        const { server, from, listed, refusal, week: load } = await open();
        from.value = '2026-02-02';
        await settled();
        expect(server.calls()).toEqual(['GET /api/tasks/upcoming', 'GET /api/tasks/upcoming?from=2026-02-02']);

        await server.at(1).answer(week('2026-02-02', '2026-02-03'));
        await server.at(0).answer(week('2026-01-05', '2026-01-06'), status);

        expect(listed()).toEqual([['a'], []]);
        expect(refusal.value).toBeNull();
        expect(load.failure).toBeNull();
        expect(load.loading).toBe(false);
    });
});
