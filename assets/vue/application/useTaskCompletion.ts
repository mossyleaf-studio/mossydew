import { reactive, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { undoOrder } from '../domain/tasks/bulk.ts';
import type { Task } from '../domain/tasks/task.ts';
import { completeTask, reopenTask } from '../infrastructure/api/tasks.ts';
import { useApi } from '../infrastructure/useApi.ts';
import { attempt } from './attempt.ts';
import { adhdMode } from './useAdhdMode.ts';
import { useCelebration } from './useCelebration.ts';
import { useToast } from './useToast.ts';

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

export function useTaskCompletion() {
    const api = useApi();
    const toast = useToast();
    const celebration = useCelebration();
    const { t } = useI18n();

    const completedText = (tasks: readonly Completable[]) => {
        const [first] = tasks;
        return first && tasks.length === 1 ? t('tasks.adhd.completed', { title: first.title }) : t('tasks.adhd.completedMany', { count: tasks.length });
    };

    async function reopen(task: Completable) {
        const held = settling.delete(task.id);
        task.done = false;
        const reopened = await attempt(() => reopenTask(task));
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

    async function complete(task: Completable, { inPlace = false, undo = true, onUndo = null }: { inPlace?: boolean; undo?: boolean; onUndo?: (() => void) | null } = {}) {
        const held = inPlace && adhdMode.value;
        const release = held ? api.hold() : null;
        if (held) settling.add(task.id);
        else task.done = true;
        const completion = await attempt(() => completeTask(task, held));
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

    return { complete, reopen, offerUndo };
}
