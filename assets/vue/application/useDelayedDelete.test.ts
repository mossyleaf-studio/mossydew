import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Task } from '../domain/tasks/task.ts';
import { pendingDeletes } from '../infrastructure/pendingDeletes.ts';
import { useDelayedDelete } from './useDelayedDelete.ts';

const mocks = vi.hoisted(() => ({
    api: { del: vi.fn(), settle: vi.fn() },
    toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('../infrastructure/useApi.ts', () => ({ useApi: () => mocks.api }));
vi.mock('./useToast.ts', () => ({ useToast: () => mocks.toast }));

const task = (id: string, parentId: string | null = null) => ({ id, parentId }) as Task;
const failure = (done: number, failed: number, error: string) => `${done}/${failed}/${error}`;
const refusal = (status: number) => Object.assign(new Error('refused'), { status });
const action = () => mocks.toast.success.mock.calls[0]![1];

describe('useDelayedDelete', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        pendingDeletes.clear();
        mocks.api.del.mockResolvedValue(null);
    });

    it('hides at once and sends one DELETE per task only when the message goes', async () => {
        useDelayedDelete()([task('b', 'a'), task('a')], 'deleted', failure);

        expect([...pendingDeletes]).toEqual(['b', 'a']);
        expect(mocks.api.settle).toHaveBeenCalledOnce();
        expect(mocks.api.del).not.toHaveBeenCalled();
        await action().expire();

        expect(mocks.api.del.mock.calls.map(([url]) => url)).toEqual(['/api/tasks/b', '/api/tasks/a']);
        expect(mocks.toast.error).not.toHaveBeenCalled();
    });

    it('brings the tasks back and sends nothing on Undo', () => {
        const onUndo = vi.fn();
        useDelayedDelete()([task('a')], 'deleted', failure, onUndo);

        action().run();

        expect(pendingDeletes.size).toBe(0);
        expect(onUndo).toHaveBeenCalledOnce();
        expect(mocks.api.del).not.toHaveBeenCalled();
    });

    it('counts a task already gone as deleted', async () => {
        mocks.api.del.mockRejectedValue(refusal(404));
        useDelayedDelete()([task('a')], 'deleted', failure);

        await action().expire();

        expect(pendingDeletes.has('a')).toBe(true);
        expect(mocks.toast.error).not.toHaveBeenCalled();
    });

    it('brings back only the refused task among several', async () => {
        mocks.api.del.mockResolvedValueOnce(null).mockRejectedValueOnce(refusal(500));
        useDelayedDelete()([task('a'), task('b')], 'deleted', failure);

        await action().expire();

        expect([...pendingDeletes]).toEqual(['a']);
        expect(mocks.toast.error).toHaveBeenCalledWith('1/1/refused');
    });

    it('keeps a refused subtask hidden when its parent was deleted', async () => {
        mocks.api.del.mockRejectedValueOnce(refusal(500)).mockResolvedValueOnce(null);
        useDelayedDelete()([task('b', 'a'), task('a')], 'deleted', failure);

        await action().expire();

        expect([...pendingDeletes]).toEqual(['b', 'a']);
        expect(mocks.toast.error).not.toHaveBeenCalled();
    });
});
