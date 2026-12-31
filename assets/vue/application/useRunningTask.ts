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
    const fetched = ref<Task | null>(null);
    const scope = getCurrentScope();
    watch(() => live.value?.taskId, (id) => {
        if (!id || !view.value || runningTask(view.value, id)) return;
        scope?.run(() => loadTask(id, fetched).catch(() => {}));
    }, { immediate: true });
    return computed(() => {
        const found = live.value && view.value && (runningTask(view.value, live.value.taskId) ?? (fetched.value?.id === live.value.taskId ? fetched.value : null));
        return found && !found.done ? { task: found, timer: live.value } : null;
    });
}
