import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

const mocks = vi.hoisted(() => ({
    planTask: vi.fn(),
    wrapUpToday: vi.fn(),
    saveLowEnergy: vi.fn(),
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const words = vi.hoisted(() => (key: string, params?: unknown) => (typeof params === 'object' ? `${key} ${JSON.stringify(params)}` : key));

vi.mock('../i18n/index.ts', () => ({ t: words }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: words }) }));
vi.mock('../infrastructure/api/tasks.ts', () => ({ planTask: mocks.planTask, wrapUpToday: mocks.wrapUpToday, planOverdueToday: vi.fn(), spreadEarlierTasks: vi.fn() }));
vi.mock('../infrastructure/api/lowEnergy.ts', () => ({ saveLowEnergy: mocks.saveLowEnergy }));
vi.mock('./useTaskCompletion.ts', () => ({ settling: new Set() }));
vi.mock('./useToast.ts', () => ({ useToast: () => mocks.toast }));

const partial = 'tasks.bulk.partial {"done":1,"failed":1,"error":"offline"}';
const tasks = [{ id: 'a', plannedOn: '2026-12-28' }, { id: 'b', plannedOn: '2026-12-29' }];
const undo = () => mocks.toast.success.mock.calls[0]![1].run();

describe('the moves of Today', () => {
    beforeEach(() => {
        vi.resetModules();
        vi.clearAllMocks();
        mocks.planTask.mockResolvedValue({});
    });

    it('offers to undo only the tasks a partial Unplan moved', async () => {
        const { useFreshStart } = await import('./useFreshStart.ts');
        mocks.planTask.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('offline'));
        await useFreshStart(ref(false)).start('unplan', tasks, () => {});

        expect(mocks.toast.error).toHaveBeenCalledWith(partial);
        mocks.planTask.mockClear();
        await undo();
        expect(mocks.planTask.mock.calls).toEqual([[tasks[0], { when: 'date', date: '2026-12-28' }]]);
    });

    it('says how many tasks a partly failed wrap-up undo gave back', async () => {
        const { useWrapUp } = await import('./useWrapUp.ts');
        mocks.wrapUpToday.mockResolvedValue({ date: '2026-12-30', ids: ['a', 'b'] });
        const { run, running } = useWrapUp();
        await run(0);
        mocks.planTask.mockRejectedValueOnce(new Error('offline'));
        await undo();
        await vi.waitFor(() => expect(running.value).toBe(false));

        expect(mocks.planTask).toHaveBeenCalledTimes(2);
        expect(mocks.toast.error).toHaveBeenCalledWith(partial);
    });

    it('puts the low-energy choice back when the save fails', async () => {
        const { useLowEnergyChoice } = await import('./useLowEnergyChoice.ts');
        let fail = (_: Error) => {};
        mocks.saveLowEnergy.mockReturnValue(new Promise((_, reject) => { fail = reject; }));
        const model = ref(false);
        const { busy, choose } = useLowEnergyChoice(model);
        const saving = choose(true);
        await choose(false);

        expect(model.value).toBe(true);
        expect(mocks.saveLowEnergy).toHaveBeenCalledOnce();
        fail(new Error('offline'));
        await saving;
        expect(model.value).toBe(false);
        expect(busy.value).toBe(false);
        expect(mocks.toast.error).toHaveBeenCalledWith('offline');
    });
});
