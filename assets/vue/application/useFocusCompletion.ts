import { ref } from 'vue';
import { isOver } from '../domain/focus/timer.ts';
import type { useFocusedTask } from './useFocusedTask.ts';
import { useFocusTimer } from './useFocusTimer.ts';
import { useStepSheet } from './useStepSheet.ts';
import { useTaskCompletion } from './useTaskCompletion.ts';
import { useTaskPlanning } from './useTaskPlanning.ts';

export function useFocusCompletion(id: () => string, { task, current, parent, lastOpenStep }: Pick<ReturnType<typeof useFocusedTask>, 'task' | 'current' | 'parent' | 'lastOpenStep'>) {
    const completing = useTaskCompletion();
    const planner = useTaskPlanning();
    const focusTimer = useFocusTimer();
    const stepSheet = useStepSheet();
    const busy = ref<string | null>(null);
    const asking = ref(false);

    const timerEnded = (of: string) => focusTimer.timer.value?.taskId === of && isOver(focusTimer.timer.value, Date.now());

    async function complete(source: string) {
        if (source !== 'last' && lastOpenStep.value) {
            if (timerEnded(id())) focusTimer.clear(id());
            asking.value = true;
            busy.value = 'asking';
            return;
        }
        const asked = id();
        const whole = task.value;
        const next = current.value;
        if (!whole || !next) return;
        busy.value = source;
        const kept = focusTimer.timer.value?.taskId === asked ? focusTimer.timer.value : null;
        const completion = await completing.complete(next, { onUndo: () => focusTimer.resume(kept) });
        if (completion && (whole.done || timerEnded(asked))) focusTimer.clear(asked);
        busy.value = null;
        asking.value = false;
    }

    function notYet() {
        const pending = current.value;
        asking.value = false;
        busy.value = null;
        if (parent.value) stepSheet.open(parent.value, { prompt: 'next', onFirstAdd: () => pending && completing.complete(pending) });
    }

    async function later(when: string) {
        if (!task.value) return false;
        busy.value = 'later';
        const planned = await planner.plan(task.value, when);
        busy.value = null;
        if (planned === null) return false;
        focusTimer.clear(id());
        return true;
    }

    return { busy, asking, complete, notYet, later };
}
