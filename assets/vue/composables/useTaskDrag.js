import { reactive } from 'vue';

const state = reactive({ task: null, zoned: false, over: null });

export function useTaskDrag() {
    return {
        state,
        start: (task) => {
            state.task = task;
            state.zoned = false;
            state.over = null;
        },
        end: () => {
            state.task = null;
            state.over = null;
        },
    };
}
