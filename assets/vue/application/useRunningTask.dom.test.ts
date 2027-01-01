import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref, type Ref } from 'vue';

const mocks = vi.hoisted(() => ({ timer: null as unknown, toast: { error: vi.fn() } }));

vi.mock('./useFocusTimer.ts', () => ({ useFocusTimer: () => ({ timer: mocks.timer, restore: () => {} }) }));
vi.mock('./useToast.ts', () => ({ useToast: () => mocks.toast }));

const timerOn = (taskId: string) => ({ taskId, startedAt: 0, endsAt: 60_000 });
const answer = (id: string) => new Response(JSON.stringify({ id, done: false }), { status: 200 });
const flush = () => new Promise((resolve) => setTimeout(resolve));

describe('useRunningTask', () => {
    let timer: Ref<ReturnType<typeof timerOn> | null>;
    let answers: Map<string, (response: Response) => void>;
    let request: ReturnType<typeof vi.fn>;

    async function start(today: { id: string; done: boolean }[] = []) {
        const { useRunningTask } = await import('./useRunningTask.ts');
        const view = ref({ date: '2026-12-30', today: today as never[], earlier: [], done: [], next: [], lowEnergy: false });
        const scope = effectScope();
        const running = scope.run(() => useRunningTask(view, ref(true), ref(1000)))!;
        return { running, scope, view };
    }

    beforeEach(() => {
        vi.resetModules();
        vi.clearAllMocks();
        timer = ref(timerOn('a'));
        mocks.timer = timer;
        answers = new Map();
        request = vi.fn((url: string) => new Promise<Response>((resolve) => answers.set(url, resolve)));
        vi.stubGlobal('fetch', request);
    });

    it('asks once for a task Today does not list', async () => {
        const { running } = await start();
        answers.get('/api/tasks/a')!(answer('a'));
        await flush();

        expect(running.value?.task.id).toBe('a');
        expect(request).toHaveBeenCalledOnce();
    });

    it('shows nothing and says nothing when the task cannot load', async () => {
        const { running } = await start();
        answers.get('/api/tasks/a')!(new Response('{}', { status: 500 }));
        await flush();

        expect(running.value).toBeNull();
        expect(mocks.toast.error).not.toHaveBeenCalled();
    });

    it('keeps a task that leaves Today while its timer runs, then asks for it', async () => {
        const { running, view } = await start([{ id: 'a', done: false }]);
        expect(request).not.toHaveBeenCalled();
        view.value = { ...view.value, today: [] };
        await flush();

        expect(running.value?.task.id).toBe('a');
        answers.get('/api/tasks/a')!(new Response('{}', { status: 404 }));
        await flush();

        expect(running.value).toBeNull();
        expect(mocks.toast.error).not.toHaveBeenCalled();
    });

    it('drops the late answer about a previous timer', async () => {
        const { running } = await start();
        timer.value = timerOn('b');
        await flush();
        answers.get('/api/tasks/b')!(answer('b'));
        await flush();
        answers.get('/api/tasks/a')!(answer('a'));
        await flush();

        expect(running.value?.task.id).toBe('b');
    });
});
