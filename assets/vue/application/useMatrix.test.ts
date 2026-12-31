import { effectScope } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeServer } from './fakeServer.ts';

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));

const task = (id: string, rank: number, quadrant = 'do_first', subtaskCount = 0) => ({ id, title: id, rank, done: false, quadrant, subtaskCount, subtasksDone: 0, projectId: null, dueOn: null, plannedOn: null, createdAt: '' });

async function open(tasks = [task('a', 0), task('b', 1)]) {
    vi.stubGlobal('document', { createElement: () => ({}), getElementById: () => null, documentElement: { dataset: {} } });
    const server = fakeServer();
    const { useMatrix } = await import('./useMatrix.ts');
    const { useToast } = await import('./useToast.ts');
    const { useSubtaskQuestion } = await import('./useSubtaskQuestion.ts');
    const matrix = effectScope().run(() => useMatrix(() => []));
    if (!matrix) throw new Error('no matrix');
    (await server.next('GET /api/matrix')).answer(200, tasks);
    await vi.waitFor(() => expect(matrix.tasks.value).not.toBeNull());
    const shown = () => matrix.zones.value.do_first.map(({ id }) => id);

    return { server, shown, question: useSubtaskQuestion(), toasts: () => useToast().toasts.map(({ type }) => type), ...matrix };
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

    async function dropParentDuringSave() {
        const a = task('a', 0, 'schedule');
        const b = task('b', 0, 'eliminate', 1);
        const c = task('c', 1);
        const opened = await open([a, b, c]);
        const { zones, arrange, server, tasks } = opened;
        const card = (id: string) => (tasks.value ?? []).filter((each) => each.id === id);
        zones.value.schedule = [];
        zones.value.eliminate = [];
        zones.value.do_first = [...card('a'), ...card('c')];
        const first = arrange('do_first', 'a');
        const save = await server.next('PUT /api/matrix/do_first/order');
        zones.value.do_first = [...card('b'), ...zones.value.do_first];
        const second = arrange('do_first', 'b');
        const accept = () => save.refresh('/api/matrix', [{ ...a, quadrant: 'do_first' }, b, c]);
        const refuse = async () => {
            save.answer(422);
            (await server.next('GET /api/matrix')).answer(200, [a, b, c]);
        };
        const sent = async (withSubtasks: boolean) => {
            opened.question.answer(withSubtasks);
            const call = await server.next('PUT /api/matrix/do_first/order');
            call.answer(200);
            await second;
            return call.body;
        };

        return { ...opened, first, accept, refuse, sent };
    }

    it.each([true, false])('saves the parent where it was dropped when the save before it is accepted during the question, subtasks %s', async (withSubtasks) => {
        const { first, accept, sent } = await dropParentDuringSave();
        accept();
        await first;

        expect(await sent(withSubtasks)).toEqual({ ids: ['b', 'a', 'c'], withSubtasks });
    });

    it('saves the parent and says why the save before it was refused during the question', async () => {
        const { first, refuse, sent, toasts } = await dropParentDuringSave();
        await refuse();
        await first;

        expect(await sent(false)).toEqual({ ids: ['b', 'c'], withSubtasks: false });
        expect(toasts()).toEqual(['error']);
    });

    it('keeps the order shown at the drop while the save before it is unanswered', async () => {
        const { sent } = await dropParentDuringSave();

        expect(await sent(false)).toEqual({ ids: ['b', 'a', 'c'], withSubtasks: false });
    });

    it('sends nothing and puts the parent back when the question is closed', async () => {
        const { first, accept, question, shown, server } = await dropParentDuringSave();
        accept();
        await first;
        question.answer(null);

        await vi.waitFor(() => expect(shown()).toEqual(['a', 'c']));
        expect(server.waiting()).toBe(0);
    });
});
