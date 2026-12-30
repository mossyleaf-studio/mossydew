import { useI18n } from 'vue-i18n';
import { movePayload, runEach } from '../domain/tasks/bulk.ts';
import { accepts, unchanged, type Zone } from '../domain/tasks/dropZones.ts';
import { useApi } from '../infrastructure/useApi.ts';
import { useSelection } from './useSelection.ts';
import { useSubtaskQuestion } from './useSubtaskQuestion.ts';
import { useToast } from './useToast.ts';
import type { Quadrant, Task } from '../domain/tasks/task.ts';
import { describeError } from './describeError.ts';

export function useBulkApply() {
    const api = useApi();
    const toast = useToast();
    const selection = useSelection();
    const question = useSubtaskQuestion();
    const { t } = useI18n();

    async function run(action: (task: Task) => unknown, tasks: readonly Task[] = selection.tasks.value) {
        const { done, failed, error } = await runEach(tasks, action);
        selection.clear();
        if (failed) toast.error(t('tasks.bulk.partial', { done, failed, error: describeError(error) }));
        else toast.success(t('tasks.bulk.done', { count: done }, done));
    }

    async function assign(zone: Zone, tasks: readonly Task[] = selection.tasks.value) {
        const moving = tasks.filter((task) => accepts(task, zone));
        const quadrant = zone.kind === 'quadrant';
        const withSubtasks = quadrant ? await question.ask(moving, zone.value as Quadrant | null) : false;
        if (withSubtasks === null) return;
        const send = (task: Task) => (quadrant
            ? api.post(`/api/tasks/${task.id}/classify`, { quadrant: zone.value, withSubtasks })
            : api.patch(`/api/tasks/${task.id}`, movePayload(task, zone.value)));
        const following = quadrant ? [] : tasks.filter((task) => moving.some((parent) => parent.id === task.parentId));
        const refused = new Map<string | null, unknown>();
        await run(async (task) => {
            if (following.includes(task)) {
                if (refused.has(task.parentId)) throw refused.get(task.parentId);
                return;
            }
            try {
                if (!unchanged(task, zone)) await send(task);
            } catch (error) {
                refused.set(task.id, error);
                throw error;
            }
        }, [...moving, ...following]);
    }

    return { run, assign };
}
