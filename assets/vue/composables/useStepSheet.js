import { reactive } from 'vue';

const state = reactive({ task: null, prompt: 'first', onFirstAdd: null });

export function useStepSheet() {
    return {
        state,
        open(task, { prompt = 'first', onFirstAdd = null } = {}) {
            Object.assign(state, { task, prompt, onFirstAdd });
        },
        close() {
            Object.assign(state, { task: null, onFirstAdd: null });
        },
    };
}
