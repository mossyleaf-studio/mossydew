import { reactive } from 'vue';

const state = reactive({ task: null });

export function useParentSheet() {
    return {
        state,
        open(task) {
            state.task = task;
        },
        close() {
            state.task = null;
        },
    };
}
