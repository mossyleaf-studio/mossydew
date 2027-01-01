import { computed, getCurrentScope, ref, watch, type Ref } from 'vue';
import { isOver } from '../domain/focus/timer.ts';
import { runningTask } from '../domain/tasks/nextUp.ts';
import type { Task } from '../domain/tasks/task.ts';
import type { TodayView } from '../domain/tasks/views.ts';
import { loadTask } from '../infrastructure/api/tasks.ts';
import { useFocusTimer } from './useFocusTimer.ts';

export function useRunningTask(view: Readonly<Ref<TodayView | null>>, calm: Readonly<Ref<boolean>>, now: Readonly<Ref<number>>) {
    const focusTimer = useFocusTimer();
    focusTimer.restore();
    const over = computed(() => focusTimer.timer.value !== null && isOver(focusTimer.timer.value, now.value));
    const live = computed(() => (calm.value && focusTimer.timer.value && !over.value ? focusTimer.timer.value : null));
    const listed = computed(() => (live.value && view.value ? runningTask(view.value, live.value.taskId) : undefined));
    const known = ref<Task | null>(null);
    const scope = getCurrentScope();
    watch(listed, (task) => { if (task) known.value = task; }, { immediate: true });
    watch(() => (view.value && !listed.value ? live.value?.taskId : undefined), (id) => {
        if (!id) return;
        const drop = () => { if (known.value?.id === id) known.value = null; };
        scope?.run(() => loadTask(id, known, drop).catch(drop));
    }, { immediate: true });
    return computed(() => {
        const found = listed.value ?? (known.value?.id === live.value?.taskId ? known.value : null);
        return live.value && view.value && found && !found.done ? { task: found, timer: live.value } : null;
    });
}
