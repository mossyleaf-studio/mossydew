import type { Task } from '../tasks/task.ts';
import { reactive } from 'vue';

interface Sheet {
    task: Task | null;
    prompt: string;
    onFirstAdd: (() => void) | null;
}

const state = reactive<Sheet>({ task: null, prompt: 'first', onFirstAdd: null });

export function useStepSheet() {
    return {
        state,
        open(task: Task, { prompt = 'first', onFirstAdd = null }: Partial<Pick<Sheet, 'prompt' | 'onFirstAdd'>> = {}) {
            Object.assign(state, { task, prompt, onFirstAdd });
        },
        close() {
            Object.assign(state, { task: null, onFirstAdd: null });
        },
    };
}
