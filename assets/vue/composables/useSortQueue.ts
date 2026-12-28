import { ref, watch } from 'vue';
import { useLoad } from './useLoad.ts';
import { sortQueue } from '../tasks/sortQueue.ts';
import type { Task } from '../tasks/task.ts';

function askedIds() {
    const state: unknown = window.history.state;
    if (typeof state !== 'object' || !state || !('ids' in state) || !Array.isArray(state.ids)) return null;
    return state.ids.filter((id): id is string => typeof id === 'string');
}

export function useSortQueue() {
    const inbox = ref<Task[] | null>(null);
    const queue = ref<Task[] | null>(null);
    useLoad('/api/tasks/inbox', inbox);
    watch(inbox, (tasks) => { if (tasks && !queue.value) queue.value = sortQueue(tasks, askedIds()); }, { immediate: true });
    return queue;
}
