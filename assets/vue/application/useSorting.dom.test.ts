import { effectScope, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSorting } from './useSorting.ts';

const mocks = vi.hoisted(() => ({ plan: vi.fn(), deleteLater: vi.fn(), changes: { edit: vi.fn(), classify: vi.fn(), estimate: vi.fn() }, queue: null as unknown }));

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('./useSortQueue.ts', () => ({ useSortQueue: () => mocks.queue }));
vi.mock('./useDelayedDelete.ts', () => ({ useDelayedDelete: () => mocks.deleteLater }));
vi.mock('./useTaskChanges.ts', () => ({ useTaskChanges: () => mocks.changes }));
vi.mock('./useTaskPlanning.ts', () => ({ useTaskPlanning: () => ({ plan: mocks.plan }) }));

type Sorting = ReturnType<typeof useSorting>;

const settle = () => new Promise((resolve) => { setTimeout(resolve); });
const mount = () => effectScope().run(() => useSorting())!;

describe('the sorting', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mocks.queue = ref(['a', 'b', 'c'].map((id) => ({ id, title: id })));
    });

    it('brings a deleted card back as the current one, also from the end', async () => {
        const sorting = mount();
        await sorting.plan('someday');
        await sorting.plan('someday');
        sorting.remove();
        expect(sorting.current.value).toBeNull();

        mocks.deleteLater.mock.calls[0]?.[3]();

        expect(sorting.current.value?.id).toBe('c');
    });

    it('keeps the card brought back while the next one is being planned', async () => {
        let planned!: (result: object) => void;
        mocks.plan.mockImplementation(() => new Promise((resolve) => { planned = resolve; }));
        const sorting = mount();
        sorting.remove();
        const saving = sorting.plan('today');
        mocks.deleteLater.mock.calls[0]?.[3]();
        planned({});
        await saving;

        expect(sorting.current.value?.id).toBe('a');
        await sorting.plan('someday');
        expect(sorting.current.value?.id).toBe('c');
    });

    it.each([
        ['move', 'edit', (sorting: Sorting) => sorting.move('p')],
        ['classify', 'classify', (sorting: Sorting) => sorting.classify('q1')],
        ['estimate', 'estimate', (sorting: Sorting) => sorting.estimate(5)],
    ] as const)('writes a late %s to the card it was made for', async (_name, change, start) => {
        let answer!: (task: object) => void;
        mocks.changes[change].mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
        const sorting = mount();
        sorting.remove();
        start(sorting);
        await settle();
        mocks.deleteLater.mock.calls[0]?.[3]();
        answer({ id: 'b', title: 'saved' });
        await settle();

        expect(sorting.current.value?.id).toBe('a');
        expect(sorting.queue.value?.map((card) => card.title)).toEqual(['a', 'saved', 'c']);
    });
});
