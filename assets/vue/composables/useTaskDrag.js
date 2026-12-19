import { reactive } from 'vue';

const state = reactive({ task: null, zoned: false });

export function useTaskDrag() {
    return {
        state,
        start: (task) => {
            state.task = task;
            state.zoned = false;
        },
        end: () => { state.task = null; },
    };
}
