import { reactive, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { runEach, undoOrder } from '../tasks/bulk.js';
import { tomorrowBlock, undoPlan } from '../tasks/tomorrow.js';
import { adhdMode } from './useAdhdMode.js';
import { useApi } from './useApi.js';
import { useCelebration } from './useCelebration.js';
import { useSubtaskQuestion } from './useSubtaskQuestion.js';
import { useToast } from './useToast.js';

export const settling = reactive(new Set());
const undoToasts = new Map();

watch(useApi().holding, (on) => {
    if (!on) settling.clear();
}, { flush: 'sync' });

export function useTaskActions() {
    const api = useApi();
    const toast = useToast();
    const celebration = useCelebration();
    const question = useSubtaskQuestion();
    const { t } = useI18n();

    async function attempt(action) {
        try {
            return await action();
        } catch (error) {
            toast.error(error.message);
            return null;
        }
    }

    const completedText = (tasks) => (tasks.length === 1
        ? t('tasks.adhd.completed', { title: tasks[0].title })
        : t('tasks.adhd.completedMany', { count: tasks.length }));

    async function reopen(task) {
        const held = settling.delete(task.id);
        task.done = false;
        const reopened = await attempt(() => api.post(`/api/tasks/${task.id}/reopen`));
        if (reopened === null && held) api.settle();
        else if (reopened === null) task.done = true;
        const entry = undoToasts.get(task.id);
        if (entry) {
            undoToasts.delete(task.id);
            entry.tasks = entry.tasks.filter((covered) => covered.id !== task.id);
            if (entry.tasks.length) toast.update(entry.id, completedText(entry.tasks));
            else toast.dismiss(entry.id);
        }
        return reopened;
    }

    function offerUndo(tasks, release = null, onUndo = null) {
        const entry = { id: null, tasks: [...tasks] };
        entry.id = toast.success(completedText(tasks), {
            label: t('ui.toast.undo'),
            run: async () => {
                let reopened = true;
                for (const task of undoOrder(entry.tasks)) reopened = (await reopen(task)) !== null && reopened;
                if (reopened) onUndo?.();
            },
            expire: () => {
                entry.tasks.forEach((task) => {
                    if (undoToasts.get(task.id) === entry) undoToasts.delete(task.id);
                });
                release?.();
            },
        });
        tasks.forEach((task) => undoToasts.set(task.id, entry));
    }

    const planEach = (tasks, payload) => runEach(tasks, (task) => api.post(`/api/tasks/${task.id}/plan`, payload(task)));

    async function restore(moved) {
        const { error } = await planEach(moved, undoPlan);
        if (error) toast.error(error);
    }

    async function postpone(task, listed) {
        const block = tomorrowBlock(task, listed.filter((each) => !settling.has(each.id))).map(({ id, plannedOn }) => ({ id, plannedOn }));
        const { failed, error, passed } = await planEach(block, () => ({ when: 'tomorrow', date: null }));
        if (error) toast.error(error);
        if (passed.length) toast.success(t('today.next.moved', { title: task.title }), { label: t('ui.toast.undo'), run: () => restore(passed) });
        return failed === 0;
    }

    async function complete(task, { inPlace = false, undo = true, onUndo = null } = {}) {
        const held = inPlace && adhdMode.value;
        const release = held ? api.hold() : null;
        if (held) settling.add(task.id);
        else task.done = true;
        const completion = await attempt(() => api.post(`/api/tasks/${task.id}/complete`, {}, { held }));
        if (completion === null) {
            settling.delete(task.id);
            task.done = false;
            release?.();
            return null;
        }
        celebration.reward(completion);
        (completion.goalsReached ?? []).forEach((title) => toast.success(t('friends.goals.reachedToast', { title })));
        if (completion.cluesRevealed > 0) toast.info(t('mysteries.clueRevealed', completion.cluesRevealed));
        if (adhdMode.value && undo) offerUndo([task], release, onUndo);
        else release?.();
        return completion;
    }

    return {
        create: (payload) => attempt(() => api.post('/api/tasks', payload)),
        edit: (task, payload) => attempt(() => api.patch(`/api/tasks/${task.id}`, payload)),
        plan: (task, when, date = null, withSubtasks = false) => attempt(() => api.post(`/api/tasks/${task.id}/plan`, { when, date, withSubtasks })),
        estimate: (task, minutes) => attempt(() => api.post(`/api/tasks/${task.id}/estimate`, { minutes })),
        async classify(task, quadrant) {
            const withSubtasks = await question.ask([task], quadrant);
            if (withSubtasks === null) return null;
            return attempt(() => api.post(`/api/tasks/${task.id}/classify`, { quadrant, withSubtasks }));
        },
        reorder: (quadrant, ids, withSubtasks = false) => attempt(() => api.put(`/api/matrix/${quadrant}/order`, { ids, withSubtasks })),
        addSubtask: (parent, title) => attempt(() => api.post(`/api/tasks/${parent.id}/subtasks`, { title })),
        nest: (task, parent) => attempt(() => api.post(`/api/tasks/${task.id}/parent`, { parentId: parent.id })),
        promote: (task) => attempt(() => api.post(`/api/tasks/${task.id}/parent`, { parentId: null })),
        moveOverdueToToday: () => attempt(() => api.post('/api/tasks/overdue/plan-today')),
        spreadEarlier: () => attempt(() => api.post('/api/tasks/earlier/spread')),
        wrapUpDay: () => attempt(() => api.post('/api/tasks/today/wrap-up')),
        complete,
        postpone,
        reopen,
        offerUndo,
        async remove(task) {
            try {
                await api.del(`/api/tasks/${task.id}`);
                toast.success(t('tasks.deleted', { title: task.title }));
                return true;
            } catch (error) {
                toast.error(error.message);
                return false;
            }
        },
    };
}
