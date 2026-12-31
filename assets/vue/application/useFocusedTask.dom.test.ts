import { effectScope, nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Task } from '../domain/tasks/task.ts';
import { useFocusedTask } from './useFocusedTask.ts';
import { useWhatComesNext } from './useWhatComesNext.ts';

const calls = vi.hoisted(() => ({ loadTask: vi.fn(), loadSubtasks: vi.fn(), freshSubtasks: vi.fn(), freshToday: vi.fn() }));

vi.mock('../infrastructure/api/tasks.ts', () => calls);
vi.mock('./useFocusTimer.ts', () => ({ useFocusTimer: () => ({ clear: vi.fn() }) }));

const settle = () => new Promise((resolve) => { setTimeout(resolve); });
const item = (id: string, over = {}) => ({ id, title: id, done: false, parentId: null, ...over }) as unknown as Task;

describe('the focused task', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        calls.loadSubtasks.mockResolvedValue([]);
    });

    it.each(['step', 'error'])('drops a late %s about the task just left', async (late) => {
        let answer!: () => void;
        calls.loadTask.mockImplementationOnce(() => new Promise((resolve, reject) => {
            answer = () => (late === 'error' ? reject(new Error()) : resolve(item('a', { parentId: 'p' })));
        }));
        calls.loadTask.mockResolvedValue(item('b'));
        const id = ref('a');
        const focused = effectScope().run(() => useFocusedTask(() => id.value))!;
        id.value = 'b';
        await nextTick();
        answer();
        await settle();

        expect(focused.failure.value).toBeNull();
        expect(calls.loadSubtasks).not.toHaveBeenCalledWith('p', expect.anything());
    });

    it('loads the steps of the new parent when the fresh answer moved the cached step', async () => {
        calls.loadTask.mockImplementation((_id, target) => {
            target.value = item('s', { parentId: 'p' });
            return Promise.resolve(target.value);
        });
        calls.loadSubtasks.mockImplementation((of, target) => {
            target.value = of === 's' ? [] : [item('s', { parentId: of })];
            return Promise.resolve(target.value);
        });
        const focused = effectScope().run(() => useFocusedTask(() => 's'))!;
        focused.task.value = item('s', { parentId: 'q' });
        await settle();

        expect(calls.loadSubtasks).toHaveBeenCalledWith('q', expect.anything());
        expect(focused.ready.value).toBe(true);
    });

    it('offers the next step of the parent without asking for Today, or nothing when the search fails', async () => {
        const task = ref<Task | null>(null);
        const after = effectScope().run(() => useWhatComesNext(() => 'a', task, ref(null)))!;
        calls.freshSubtasks.mockResolvedValueOnce([item('b', { parentId: 'p' })]);
        task.value = item('a', { done: true, parentId: 'p' });
        await settle();
        expect(after.value?.task.id).toBe('b');
        expect(calls.freshToday).not.toHaveBeenCalled();

        calls.freshToday.mockRejectedValue(new Error());
        task.value = item('c', { done: true });
        await settle();
        expect(after.value).toBeNull();
    });

    it('drops what comes next once the task is reopened', async () => {
        let answer!: (view: object) => void;
        calls.freshToday.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
        const task = ref<Task | null>(item('a', { done: true }));
        const after = effectScope().run(() => useWhatComesNext(() => 'a', task, ref(null)))!;
        task.value = item('a');
        await nextTick();
        answer({ date: '2026-01-01', next: [{ task: item('b') }] });
        await settle();

        expect(after.value).toBeUndefined();
    });
});
