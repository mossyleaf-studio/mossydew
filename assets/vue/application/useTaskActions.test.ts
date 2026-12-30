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

describe('useTaskActions', () => {
    let actions: ReturnType<typeof import('./useTaskActions.ts').useTaskActions>;
    let settling: Set<string>;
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
        const module = await import('./useTaskActions.ts');
        settling = module.settling;
        actions = module.useTaskActions();
    });

    describe('complete', () => {
        it('clears the hold and shows no Undo when a held completion fails', async () => {
            mocks.api.post.mockRejectedValue(new Error('offline'));

            const result = await actions.complete(task, { inPlace: true });

            expect(result).toBeNull();
            expect(settling.has('a')).toBe(false);
            expect(task.done).toBe(false);
            expect(release).toHaveBeenCalledOnce();
            expect(mocks.toast.success).not.toHaveBeenCalled();
            expect(mocks.toast.error).toHaveBeenCalledWith('offline');
        });

        it('keeps the row settling and releases the hold when the Undo toast expires', async () => {
            mocks.api.post.mockResolvedValue({});

            await actions.complete(task, { inPlace: true });

            expect(settling.has('a')).toBe(true);
            expect(task.done).toBe(false);
            expect(release).not.toHaveBeenCalled();
            mocks.toast.success.mock.calls[0]![1].expire();
            expect(release).toHaveBeenCalledOnce();
        });

        it('releases its own hold and offers no Undo when undo is false', async () => {
            mocks.api.post.mockResolvedValue({});

            await actions.complete(task, { inPlace: true, undo: false });

            expect(mocks.api.hold).toHaveBeenCalledOnce();
            expect(release).toHaveBeenCalledOnce();
            expect(mocks.api.settle).not.toHaveBeenCalled();
            expect(mocks.toast.success).not.toHaveBeenCalled();
        });

        it('completes at once without hold or Undo when ADHD mode is off', async () => {
            mocks.adhd.adhdMode.value = false;
            mocks.api.post.mockResolvedValue({});

            await actions.complete(task, { inPlace: true });

            expect(mocks.api.hold).not.toHaveBeenCalled();
            expect(task.done).toBe(true);
            expect(mocks.toast.success).not.toHaveBeenCalled();
        });
    });

    describe('reopen', () => {
        it('settles the lists instead of forcing done when reopening a held task fails', async () => {
            settling.add('a');
            mocks.api.post.mockRejectedValue(new Error('gone'));

            await actions.reopen(task);

            expect(mocks.api.settle).toHaveBeenCalledOnce();
            expect(task.done).toBe(false);
            expect(settling.has('a')).toBe(false);
        });

        it('puts a non-held task back to done when reopening fails', async () => {
            task.done = true;
            mocks.api.post.mockRejectedValue(new Error('gone'));

            await actions.reopen(task);

            expect(mocks.api.settle).not.toHaveBeenCalled();
            expect(task.done).toBe(true);
            expect(mocks.toast.error).toHaveBeenCalledWith('gone');
        });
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
