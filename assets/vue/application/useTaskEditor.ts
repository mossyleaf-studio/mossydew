import type { Task } from '../domain/tasks/task.ts';
import { reactive } from 'vue';

const state = reactive<{ open: boolean; task: Task | null }>({ open: false, task: null });

export function useTaskEditor() {
    return {
        state,
        edit(task: Task) {
            state.task = task;
            state.open = true;
        },
    };
}
