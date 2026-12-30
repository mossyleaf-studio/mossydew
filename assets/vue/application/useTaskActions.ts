import { reactive, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { runEach, undoOrder } from '../domain/tasks/bulk.ts';
import { tomorrowBlock, undoPlan } from '../domain/tasks/tomorrow.ts';
import { adhdMode } from './useAdhdMode.ts';
import { useApi } from '../infrastructure/useApi.ts';
import { useCelebration } from './useCelebration.ts';
import type { Completion } from '../domain/player/completion.ts';
import { useSubtaskQuestion } from './useSubtaskQuestion.ts';
import { useToast } from './useToast.ts';
import type { Quadrant, Task } from '../domain/tasks/task.ts';
import { describeError } from './describeError.ts';

type Completable = Pick<Task, 'id' | 'title' | 'done'>;

interface UndoEntry {
    id: number | null;
    tasks: Completable[];
}

export const settling = reactive(new Set<string>());
const undoToasts = new Map<string, UndoEntry>();

watch(useApi().holding, (on) => {
    if (!on) settling.clear();
}, { flush: 'sync' });

export function useTaskActions() {
    const api = useApi();
    const toast = useToast();
    const celebration = useCelebration();
    const question = useSubtaskQuestion();
    const { t } = useI18n();

    async function attempt<T>(action: () => Promise<T>) {
        try {
            return await action();
        } catch (error) {
            toast.error(describeError(error));
            return null;
        }
    }

    const completedText = (tasks: readonly Completable[]) => {
        const [first] = tasks;
        return first && tasks.length === 1 ? t('tasks.adhd.completed', { title: first.title }) : t('tasks.adhd.completedMany', { count: tasks.length });
    };

    async function reopen(task: Completable) {
        const held = settling.delete(task.id);
        task.done = false;
        const reopened = await attempt(() => api.post(`/api/tasks/${task.id}/reopen`));
        if (reopened === null && held) api.settle();
        else if (reopened === null) task.done = true;
        const entry = undoToasts.get(task.id);
        if (entry && entry.id !== null) {
            undoToasts.delete(task.id);
            entry.tasks = entry.tasks.filter((covered) => covered.id !== task.id);
            if (entry.tasks.length) toast.update(entry.id, completedText(entry.tasks));
            else toast.dismiss(entry.id);
        }
        return reopened;
    }

    function offerUndo(tasks: readonly Completable[], release: (() => void) | null = null, onUndo: (() => void) | null = null) {
        const entry: UndoEntry = { id: null, tasks: [...tasks] };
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

    const planEach = <T extends Pick<Task, 'id'>>(tasks: readonly T[], payload: (task: T) => unknown) => runEach(tasks, (task) => api.post(`/api/tasks/${task.id}/plan`, payload(task)));

    async function restore(moved: readonly Pick<Task, 'id' | 'plannedOn'>[]) {
        const { failed, error } = await planEach(moved, undoPlan);
        if (failed) toast.error(describeError(error));
    }

    async function postpone(task: Pick<Task, 'id' | 'title' | 'done' | 'parentId' | 'plannedOn'>, listed: readonly Pick<Task, 'id' | 'parentId' | 'done' | 'plannedOn'>[]) {
        const block = tomorrowBlock(task, listed.filter((each) => !settling.has(each.id))).map(({ id, plannedOn }) => ({ id, plannedOn }));
        const { failed, error, passed } = await planEach(block, () => ({ when: 'tomorrow', date: null }));
        if (failed) toast.error(describeError(error));
        if (passed.length) toast.success(t('today.next.moved', { title: task.title }), { label: t('ui.toast.undo'), run: () => restore(passed) });
        return failed === 0;
    }

    async function complete(task: Completable, { inPlace = false, undo = true, onUndo = null }: { inPlace?: boolean; undo?: boolean; onUndo?: (() => void) | null } = {}) {
        const held = inPlace && adhdMode.value;
        const release = held ? api.hold() : null;
        if (held) settling.add(task.id);
        else task.done = true;
        const completion = await attempt(() => api.post<Completion>(`/api/tasks/${task.id}/complete`, {}, { held }));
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
        create: (payload: object) => attempt(() => api.post('/api/tasks', payload)),
        edit: (task: Pick<Task, 'id'>, payload: object) => attempt(() => api.patch<Task>(`/api/tasks/${task.id}`, payload)),
        plan: (task: Pick<Task, 'id'>, when: string, date: string | null = null, withSubtasks = false) => attempt(() => api.post(`/api/tasks/${task.id}/plan`, { when, date, withSubtasks })),
        estimate: (task: Pick<Task, 'id'>, minutes: number | null) => attempt(() => api.post<Task>(`/api/tasks/${task.id}/estimate`, { minutes })),
        async classify(task: Pick<Task, 'id' | 'title' | 'quadrant' | 'done' | 'subtasksDone' | 'subtaskCount'>, quadrant: Quadrant | null) {
            const withSubtasks = await question.ask([task], quadrant);
            if (withSubtasks === null) return null;
            return attempt(() => api.post<Task>(`/api/tasks/${task.id}/classify`, { quadrant, withSubtasks }));
        },
        reorder: (quadrant: Quadrant, ids: string[], withSubtasks = false) => attempt(() => api.put(`/api/matrix/${quadrant}/order`, { ids, withSubtasks }).then(() => true)),
        addSubtask: (parent: Pick<Task, 'id'>, title: string) => attempt(() => api.post(`/api/tasks/${parent.id}/subtasks`, { title })),
        nest: (task: Pick<Task, 'id'>, parent: Pick<Task, 'id'>) => attempt(() => api.post(`/api/tasks/${task.id}/parent`, { parentId: parent.id })),
        promote: (task: Pick<Task, 'id'>) => attempt(() => api.post(`/api/tasks/${task.id}/parent`, { parentId: null })),
        moveOverdueToToday: () => attempt(() => api.post('/api/tasks/overdue/plan-today')),
        spreadEarlier: () => attempt(() => api.post('/api/tasks/earlier/spread')),
        wrapUpDay: () => attempt(() => api.post<{ date: string; ids: string[] }>('/api/tasks/today/wrap-up')),
        complete,
        postpone,
        reopen,
        offerUndo,
        remove: async (task: Pick<Task, 'id' | 'title'>) => (await attempt(() => api.del(`/api/tasks/${task.id}`).then(() => {
            toast.success(t('tasks.deleted', { title: task.title }));
            return true;
        }))) === true,
    };
}
