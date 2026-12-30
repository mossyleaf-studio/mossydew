import { useI18n } from 'vue-i18n';
import { runEach, stillThere } from '../domain/tasks/bulk.ts';
import type { Task } from '../domain/tasks/task.ts';
import { deleteTask } from '../infrastructure/api/tasks.ts';
import { pendingDeletes } from '../infrastructure/pendingDeletes.ts';
import { useApi, type ApiError } from '../infrastructure/useApi.ts';
import { describeError } from './describeError.ts';
import { useToast } from './useToast.ts';

type Failure = (done: number, failed: number, error: string) => string;

async function deleteOne(task: Task) {
    try {
        await deleteTask(task);
    } catch (error) {
        if ((error as ApiError).status !== 404) throw error;
    }
}

export function useDelayedDelete() {
    const api = useApi();
    const toast = useToast();
    const { t } = useI18n();

    async function send(tasks: readonly Task[], failure: Failure) {
        const { error, passed } = await runEach(tasks, deleteOne);
        const kept = stillThere(tasks, passed);
        if (!kept.length) return;
        kept.forEach((task) => pendingDeletes.delete(task.id));
        toast.error(failure(tasks.length - kept.length, kept.length, describeError(error)));
    }

    return function deleteLater(tasks: readonly Task[], message: string, failure: Failure, onUndo?: () => void) {
        api.settle();
        tasks.forEach((task) => pendingDeletes.add(task.id));
        toast.success(message, {
            label: t('ui.toast.undo'),
            run: () => {
                tasks.forEach((task) => pendingDeletes.delete(task.id));
                onUndo?.();
            },
            expire: () => send(tasks, failure),
        });
    };
}
