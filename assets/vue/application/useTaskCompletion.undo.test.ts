import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref, type Ref } from 'vue';
const mocks = vi.hoisted(() => ({
    api: { post: vi.fn(), hold: vi.fn(), settle: vi.fn(), holding: null as Ref<boolean> | null },
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn(), update: vi.fn() },
    celebration: { reward: vi.fn() },
    adhd: { adhdMode: { value: true } },
}));

vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('../infrastructure/useApi.ts', () => ({ useApi: () => mocks.api }));
vi.mock('./useToast.ts', () => ({ useToast: () => mocks.toast }));
vi.mock('./useCelebration.ts', () => ({ useCelebration: () => mocks.celebration }));
vi.mock('./useSubtaskQuestion.ts', () => ({ useSubtaskQuestion: () => ({ ask: vi.fn() }) }));
vi.mock('./useAdhdMode.ts', () => ({ adhdMode: mocks.adhd.adhdMode }));

describe('useTaskCompletion', () => {
    let actions: ReturnType<typeof import('./useTaskCompletion.ts').useTaskCompletion>;
    let release: () => void;
    let task: { id: string; title: string; done: boolean };

    beforeEach(async () => {
        vi.resetModules();
        vi.clearAllMocks();
        mocks.api.holding = ref(false);
        mocks.adhd.adhdMode.value = true;
        release = vi.fn();
        mocks.api.hold.mockReturnValue(release);
        task = { id: 'a', title: 'Write', done: false };
        const module = await import('./useTaskCompletion.ts');
        actions = module.useTaskCompletion();
    });

    describe('offerUndo', () => {
        const three = () => ['a', 'b', 'c'].map((id) => ({ id, title: id, done: true }));

        it('keeps a bulk toast for the other tasks when one is reopened', async () => {
            mocks.toast.success.mockReturnValue(7);
            mocks.api.post.mockResolvedValue({});
            const tasks = three();
            actions.offerUndo(tasks);

            await actions.reopen(tasks[0]!);

            expect(mocks.toast.dismiss).not.toHaveBeenCalled();
            expect(mocks.toast.update).toHaveBeenCalledWith(7, 'tasks.adhd.completedMany');
            mocks.api.post.mockClear();
            await mocks.toast.success.mock.calls[0]![1].run();
            expect(mocks.api.post.mock.calls.map(([url]) => url)).toEqual(['/api/tasks/c/reopen', '/api/tasks/b/reopen']);
        });

        it('updates to the single text, then dismisses when the last covered task is reopened', async () => {
            mocks.toast.success.mockReturnValue(7);
            mocks.api.post.mockResolvedValue({});
            const [a, b] = three();
            actions.offerUndo([a!, b!]);

            await actions.reopen(a!);
            expect(mocks.toast.update).toHaveBeenCalledWith(7, 'tasks.adhd.completed');
            expect(mocks.toast.dismiss).not.toHaveBeenCalled();

            await actions.reopen(b!);
            expect(mocks.toast.dismiss).toHaveBeenCalledOnce();
            expect(mocks.toast.dismiss).toHaveBeenCalledWith(7);
        });

        it('runs onUndo once after a successful Undo', async () => {
            mocks.api.post.mockResolvedValue({});
            const onUndo = vi.fn();
            await actions.complete(task, { onUndo });
            expect(onUndo).not.toHaveBeenCalled();
            await mocks.toast.success.mock.calls[0]![1].run();
            expect(onUndo).toHaveBeenCalledOnce();
        });

        it('does not run onUndo when the reopen fails', async () => {
            mocks.api.post.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('gone'));
            const onUndo = vi.fn();
            await actions.complete(task, { onUndo });
            await mocks.toast.success.mock.calls[0]![1].run();
            expect(onUndo).not.toHaveBeenCalled();
            expect(mocks.toast.error).toHaveBeenCalledWith('gone');
        });

        it('does not run onUndo when the toast expires', async () => {
            mocks.api.post.mockResolvedValue({});
            const onUndo = vi.fn();
            await actions.complete(task, { onUndo });
            mocks.toast.success.mock.calls[0]![1].expire();
            expect(onUndo).not.toHaveBeenCalled();
        });

        it('forgets the toast once it expires', async () => {
            mocks.api.post.mockResolvedValue({});
            mocks.toast.success.mockReturnValue(3);

            await actions.complete(task, { inPlace: true });
            mocks.toast.success.mock.calls[0]![1].expire();
            await actions.reopen(task);

            expect(release).toHaveBeenCalledOnce();
            expect(mocks.toast.dismiss).not.toHaveBeenCalled();
            expect(mocks.toast.update).not.toHaveBeenCalled();
        });
    });
});
