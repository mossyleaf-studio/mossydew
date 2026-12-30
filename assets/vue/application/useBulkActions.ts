import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { runEach, subtasksDeletedToo, subtasksFirst } from '../domain/tasks/bulk.ts';
import type { Quadrant, Task } from '../domain/tasks/task.ts';
import { planTask } from '../infrastructure/api/tasks.ts';
import { useApi } from '../infrastructure/useApi.ts';
import { describeError } from './describeError.ts';
import { adhdMode } from './useAdhdMode.ts';
import { useBulkApply } from './useBulkApply.ts';
import { useDelayedDelete } from './useDelayedDelete.ts';
import { useSelection } from './useSelection.ts';
import { settling, useTaskCompletion } from './useTaskCompletion.ts';
import { useToast } from './useToast.ts';

export const PLANS = ['today', 'tomorrow', 'next_week', 'none'] as const;

export function useBulkActions() {
    const { t } = useI18n();
    const api = useApi();
    const toast = useToast();
    const completing = useTaskCompletion();
    const selection = useSelection();
    const deleteLater = useDelayedDelete();
    const { run, assign } = useBulkApply();

    function completer(options?: { inPlace: boolean; undo: boolean }) {
        const completedParents = new Set<string>();
        return async (task: Task) => {
            if (completedParents.has(task.id)) {
                if (options?.inPlace) settling.add(task.id);
                return;
            }
            const completion = await completing.complete(task, options);
            if (completion === null) throw new Error(t('tasks.bulk.refused'));
            if (completion.parent?.done) completedParents.add(completion.parent.id);
        };
    }

    async function completeHeld() {
        const release = api.hold();
        const { done, failed, error, passed } = await runEach(subtasksFirst(selection.tasks.value), completer({ inPlace: true, undo: false }));
        selection.clear();
        if (failed) toast.error(t('tasks.bulk.partial', { done, failed, error: describeError(error) }));
        if (passed.length) completing.offerUndo(passed, release);
        else release();
    }

    return {
        complete: () => (adhdMode.value ? completeHeld() : run(completer(), subtasksFirst(selection.tasks.value))),
        plan: (when: (typeof PLANS)[number]) => run((task) => planTask(task, { when, date: null })),
        classify: (quadrant: Quadrant | null) => assign({ kind: 'quadrant', value: quadrant }),
        move: (projectId: string | null) => assign({ kind: 'project', value: projectId }),
        alsoDeleted: computed(() => subtasksDeletedToo(selection.tasks.value)),
        remove() {
            const tasks = subtasksFirst(selection.tasks.value);
            selection.clear();
            deleteLater(tasks, t('tasks.bulk.deleted', { count: tasks.length }, tasks.length), (done, failed, error) => t('tasks.bulk.partial', { done, failed, error }));
        },
    };
}
