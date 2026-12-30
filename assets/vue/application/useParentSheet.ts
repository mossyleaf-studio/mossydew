import type { Task } from '../domain/tasks/task.ts';
import { reactive } from 'vue';

const state = reactive<{ task: Task | null }>({ task: null });

export function useParentSheet() {
    return {
        state,
        open(task: Task) {
            state.task = task;
        },
        close() {
            state.task = null;
        },
    };
}
