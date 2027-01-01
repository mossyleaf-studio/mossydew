import type { Task } from '../domain/tasks/task.ts';
import { reactive } from 'vue';

type Deleted = (id: string) => void;

const state = reactive<{ open: boolean; task: Task | null; onDeleted: Deleted | null }>({ open: false, task: null, onDeleted: null });

export function useTaskEditor() {
    return {
        state,
        edit(task: Task, { onDeleted = null }: { onDeleted?: Deleted | null } = {}) {
            state.onDeleted = onDeleted;
            state.task = task;
            state.open = true;
        },
    };
}
