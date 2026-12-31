import { ref, watch, type Ref } from 'vue';
import { afterDone } from '../domain/focus/afterDone.ts';
import type { NextReason } from '../domain/tasks/nextUp.ts';
import type { Task } from '../domain/tasks/task.ts';
import { freshSubtasks, freshToday } from '../infrastructure/api/tasks.ts';
import { useFocusTimer } from './useFocusTimer.ts';

export type After = { task: Task; reason: null; today?: string } | { task: Task; reason: NextReason; dueOn: string | null; today: string };

export function useWhatComesNext(id: () => string, task: Ref<Task | null>, busy: Ref<string | null>) {
    const focusTimer = useFocusTimer();
    const after = ref<After | null | undefined>(undefined);
    let lookup = 0;

    async function lookUp(item: Task) {
        const mine = lookup;
        let found: After | null;
        try {
            const steps = item.parentId ? await freshSubtasks(item.parentId) : [];
            found = afterDone(item, steps, []);
            if (!found) {
                const view = await freshToday();
                const entry = afterDone(item, steps, view.next);
                found = entry && { ...entry, today: view.date };
            }
        } catch {
            found = null;
        }
        if (mine === lookup) after.value = found;
    }

    watch(() => (task.value?.done && busy.value === null ? task.value.id : null), (settled) => {
        lookup += 1;
        after.value = undefined;
        if (!settled || !task.value) return;
        focusTimer.clear(id());
        void lookUp(task.value);
    }, { immediate: true });

    return after;
}
