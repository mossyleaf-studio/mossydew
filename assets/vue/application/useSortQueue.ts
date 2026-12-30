import { ref, watch } from 'vue';
import { useApi } from '../infrastructure/useApi.ts';
import { useLoad } from './useLoad.ts';
import { sortQueue } from '../domain/tasks/sortQueue.ts';
import type { Task } from '../domain/tasks/task.ts';

function askedIds() {
    const state: unknown = window.history.state;
    if (typeof state !== 'object' || !state || !('ids' in state) || !Array.isArray(state.ids)) return null;
    return state.ids.filter((id): id is string => typeof id === 'string');
}

export function useSortQueue() {
    const inbox = ref<Task[] | null>(null);
    const queue = ref<Task[] | null>(null);
    const settled = ref(false);
    const url = '/api/tasks/inbox';
    useLoad(url, inbox);
    useApi().reload(url).catch(() => {}).finally(() => { settled.value = true; });
    watch([inbox, settled], () => {
        if (settled.value && inbox.value && !queue.value) queue.value = sortQueue(inbox.value, askedIds());
    });
    return queue;
}
