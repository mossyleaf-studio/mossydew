import type { Ref } from 'vue';
import { t } from '../i18n/index.ts';
import { runEach } from '../domain/tasks/bulk.ts';
import type { Task } from '../domain/tasks/task.ts';
import { planTask } from '../infrastructure/api/tasks.ts';
import { describeError } from './describeError.ts';
import { useToast } from './useToast.ts';

export async function undoMoves(moved: readonly Pick<Task, 'id' | 'plannedOn'>[], running: Ref<boolean>) {
    const toast = useToast();
    running.value = true;
    const { done, failed, error } = await runEach(moved, (task) => planTask(task, { when: 'date', date: task.plannedOn }));
    if (failed) toast.error(t('tasks.bulk.partial', { done, failed, error: describeError(error) }));
    else toast.success(t('today.adhd.undone'));
    running.value = false;
}
