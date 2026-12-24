import { reactive } from 'vue';

const state = reactive({ task: null, tasks: [], selection: false, zoned: false, over: null });

export function useTaskDrag() {
    return {
        state,
        start: (task, selected = null) => {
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
