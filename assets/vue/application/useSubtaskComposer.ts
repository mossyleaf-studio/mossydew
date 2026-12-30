import type { Task } from '../domain/tasks/task.ts';
import { reactive } from 'vue';

const state = reactive<{ parentId: string | null }>({ parentId: null });

export function useSubtaskComposer() {
    return {
        state,
        open: (task: Pick<Task, 'id'>) => { state.parentId = task.id; },
        close: () => { state.parentId = null; },
    };
}
