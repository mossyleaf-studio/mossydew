import { ref, watch } from 'vue';
import { useLoad } from './useLoad.ts';
import { loadInbox, reloadInbox } from '../infrastructure/api/tasks.ts';
import { sortQueue } from '../domain/tasks/sortQueue.ts';
import type { Task } from '../domain/tasks/task.ts';
import { pendingDeletes } from '../infrastructure/pendingDeletes.ts';

export const queueToSort = <T extends Parameters<typeof sortQueue>[0][number]>(tasks: readonly T[], ids: readonly string[] | null = null) => sortQueue(tasks, pendingDeletes, ids);

function askedIds() {
    const state: unknown = window.history.state;
    if (typeof state !== 'object' || !state || !('ids' in state) || !Array.isArray(state.ids)) return null;
    return state.ids.filter((id): id is string => typeof id === 'string');
}

export function useSortQueue() {
    const inbox = ref<Task[] | null>(null);
    const queue = ref<Task[] | null>(null);
    const settled = ref(false);
    useLoad(loadInbox, inbox);
    reloadInbox().catch(() => {}).finally(() => { settled.value = true; });
    watch([inbox, settled], () => {
        if (settled.value && inbox.value && !queue.value) queue.value = queueToSort(inbox.value, askedIds());
    });
    return queue;
}
