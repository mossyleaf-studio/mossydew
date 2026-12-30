import { ref, watch } from 'vue';
import type { Task } from '../domain/tasks/task.ts';
import { loadSubtasks } from '../infrastructure/api/tasks.ts';
import { describeError } from './describeError.ts';
import { useToast } from './useToast.ts';

export function useChecklist(taskId: () => string) {
    const toast = useToast();
    const subtasks = ref<Task[] | null>(null);

    watch(taskId, (id) => {
        subtasks.value = null;
        loadSubtasks(id, subtasks).catch((error) => toast.error(describeError(error)));
    }, { immediate: true });

    return { subtasks };
}
