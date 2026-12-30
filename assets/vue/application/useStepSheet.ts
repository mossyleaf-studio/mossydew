import { reactive } from 'vue';

interface Sheet {
    task: { id: string; title: string | null } | null;
    prompt: string;
    onFirstAdd: (() => void) | null;
}

const state = reactive<Sheet>({ task: null, prompt: 'first', onFirstAdd: null });

export function useStepSheet() {
    return {
        state,
        open(task: { id: string; title: string | null }, { prompt = 'first', onFirstAdd = null }: Partial<Pick<Sheet, 'prompt' | 'onFirstAdd'>> = {}) {
            Object.assign(state, { task, prompt, onFirstAdd });
        },
        close() {
            Object.assign(state, { task: null, onFirstAdd: null });
        },
    };
}
