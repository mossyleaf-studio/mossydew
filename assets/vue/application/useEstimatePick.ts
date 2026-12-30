import { computed, reactive, type Ref } from 'vue';
import { useTaskChanges } from './useTaskChanges.ts';
import type { Task } from '../domain/tasks/task.ts';

export function useEstimatePick(task: Ref<Task | null>) {
    const changes = useTaskChanges();
    const picked = reactive(new Map<string, number | null>());
    const shownEstimate = computed(() => (picked.has(task.value?.id ?? '') ? picked.get(task.value?.id ?? '') ?? null : task.value?.estimateMinutes ?? null));

    async function estimate(item: Task, minutes: number | null) {
        const saving = picked.has(item.id);
        picked.set(item.id, minutes);
        if (saving) return;
        let sent: number | null;
        do {
            sent = picked.get(item.id) ?? null;
            await changes.estimate(item, sent);
        } while (picked.get(item.id) !== sent);
        picked.delete(item.id);
    }

    return { shownEstimate, estimate };
}
