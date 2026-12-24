import { useI18n } from 'vue-i18n';
import { movePayload, runEach } from '../tasks/bulk.js';
import { accepts, unchanged } from '../tasks/dropZones.js';
import { useApi } from './useApi.js';
import { useSelection } from './useSelection.js';
import { useSubtaskQuestion } from './useSubtaskQuestion.js';
import { useToast } from './useToast.js';

export function useBulkApply() {
    const api = useApi();
    const toast = useToast();
    const selection = useSelection();
    const question = useSubtaskQuestion();
    const { t } = useI18n();

    async function run(action, tasks = selection.tasks.value) {
        const { done, failed, error } = await runEach(tasks, action);
        selection.clear();
        if (failed) toast.error(t('tasks.bulk.partial', { done, failed, error }));
        else toast.success(t('tasks.bulk.done', { count: done }, done));
    }

    async function assign(zone, tasks = selection.tasks.value) {
        const moving = tasks.filter((task) => accepts(task, zone));
        const quadrant = zone.kind === 'quadrant';
        const withSubtasks = quadrant ? await question.ask(moving, zone.value) : false;
        if (withSubtasks === null) return;
        const send = (task) => (quadrant
            ? api.post(`/api/tasks/${task.id}/classify`, { quadrant: zone.value, withSubtasks })
            : api.patch(`/api/tasks/${task.id}`, movePayload(task, zone.value)));
        await run(async (task) => {
            if (!unchanged(task, zone)) await send(task);
        }, moving);
    }

    return { run, assign };
}
