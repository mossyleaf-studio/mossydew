import { effectScope } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeServer } from './fakeServer.ts';

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));

const task = (id: string, rank: number) => ({ id, title: id, rank, done: false, quadrant: 'do_first', projectId: null, dueOn: null, plannedOn: null, createdAt: '' });

async function open() {
    vi.stubGlobal('document', { createElement: () => ({}), getElementById: () => null, documentElement: { dataset: {} } });
    const server = fakeServer();
    const { useMatrix } = await import('./useMatrix.ts');
    const { useToast } = await import('./useToast.ts');
    const matrix = effectScope().run(() => useMatrix(() => []));
    if (!matrix) throw new Error('no matrix');
    (await server.next('GET /api/matrix')).answer(200, [task('a', 0), task('b', 1)]);
    await vi.waitFor(() => expect(matrix.tasks.value).not.toBeNull());
    const shown = () => matrix.zones.value.do_first.map(({ id }) => id);

    return { server, shown, toasts: () => useToast().toasts.map(({ type }) => type), ...matrix };
}

describe('useMatrix', () => {
    beforeEach(() => vi.resetModules());

    it('shows the last answer at once when an order is refused, then the matrix read again', async () => {
        const { server, zones, arrange, shown, toasts } = await open();
        zones.value.do_first = [...zones.value.do_first].reverse();

        const done = arrange('do_first');
        (await server.next('PUT /api/matrix/do_first/order')).answer(422);
        const again = await server.next('GET /api/matrix');
        expect(shown()).toEqual(['a', 'b']);

        again.answer(200, [task('c', 0)]);
        await done;
        expect(shown()).toEqual(['c']);
        expect(toasts()).toEqual(['error']);
    });

    it('keeps the last answer and says nothing more when the second read fails', async () => {
        const { server, zones, arrange, shown, toasts } = await open();
        zones.value.do_first = [...zones.value.do_first].reverse();

        const done = arrange('do_first');
        (await server.next('PUT /api/matrix/do_first/order')).answer(422);
        (await server.next('GET /api/matrix')).answer(500);
        await done;

        expect(shown()).toEqual(['a', 'b']);
        expect(toasts()).toEqual(['error']);
    });
});
