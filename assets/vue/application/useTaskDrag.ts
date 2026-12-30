import type { Task } from '../domain/tasks/task.ts';
import { reactive } from 'vue';

interface Drag {
    task: Task | null;
    tasks: Task[];
    selection: boolean;
    zoned: boolean;
    over: string | null;
}

const state = reactive<Drag>({ task: null, tasks: [], selection: false, zoned: false, over: null });

export function useTaskDrag() {
    return {
        state,
        start: (task: Task, selected: Task[] | null = null) => {
            state.task = task;
            state.tasks = selected ?? [task];
            state.selection = selected !== null;
            state.zoned = false;
            state.over = null;
        },
        end: () => {
            state.task = null;
            state.tasks = [];
            state.selection = false;
            state.over = null;
        },
    };
}
