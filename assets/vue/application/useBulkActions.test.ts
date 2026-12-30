import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Task } from '../domain/tasks/task.ts';
import { useBulkActions } from './useBulkActions.ts';

const mocks = vi.hoisted(() => ({
    release: vi.fn(),
    complete: vi.fn(),
    offerUndo: vi.fn(),
    error: vi.fn(),
    clear: vi.fn(),
}));

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('../infrastructure/useApi.ts', () => ({ useApi: () => ({ hold: () => mocks.release }) }));
vi.mock('../infrastructure/api/tasks.ts', () => ({ planTask: vi.fn() }));
vi.mock('./describeError.ts', () => ({ describeError: () => 'no' }));
vi.mock('./useAdhdMode.ts', () => ({ adhdMode: { value: true } }));
vi.mock('./useBulkApply.ts', () => ({ useBulkApply: () => ({}) }));
vi.mock('./useDelayedDelete.ts', () => ({ useDelayedDelete: () => vi.fn() }));
vi.mock('./useSelection.ts', () => ({ useSelection: () => ({ tasks: { value: [{ id: 'a' }, { id: 'b' }] }, clear: mocks.clear }) }));
vi.mock('./useTaskCompletion.ts', () => ({ settling: new Set(), useTaskCompletion: () => ({ complete: mocks.complete, offerUndo: mocks.offerUndo }) }));
vi.mock('./useToast.ts', () => ({ useToast: () => ({ error: mocks.error }) }));

describe('useBulkActions, a held completion', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('offers one Undo for the tasks that passed and says how many failed', async () => {
        mocks.complete.mockImplementation((task: Task) => Promise.resolve(task.id === 'a' ? {} : null));

        await useBulkActions().complete();

        expect(mocks.offerUndo).toHaveBeenCalledExactlyOnceWith([{ id: 'a' }], mocks.release);
        expect(mocks.error).toHaveBeenCalledOnce();
        expect(mocks.release).not.toHaveBeenCalled();
    });

    it('releases the lists at once when every task is refused', async () => {
        mocks.complete.mockResolvedValue(null);

        await useBulkActions().complete();

        expect(mocks.release).toHaveBeenCalledOnce();
        expect(mocks.offerUndo).not.toHaveBeenCalled();
    });
});
