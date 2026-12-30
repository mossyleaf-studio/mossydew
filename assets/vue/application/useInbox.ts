import { computed, ref } from 'vue';
import type { Task } from '../domain/tasks/task.ts';
import { loadInbox } from '../infrastructure/api/tasks.ts';
import { useLoad } from './useLoad.ts';
import { queueToSort } from './useSortQueue.ts';

export function useInbox() {
    const tasks = ref<Task[] | null>(null);
    useLoad(loadInbox, tasks);

    const sortable = computed(() => tasks.value !== null && queueToSort(tasks.value).length > 0);

    return { tasks, sortable };
}
