import { computed, ref, watch } from 'vue';
import { nextStep } from '../domain/tasks/subtasks.ts';
import type { Task } from '../domain/tasks/task.ts';
import { loadSubtasks, loadTask } from '../infrastructure/api/tasks.ts';
import { ApiError } from '../infrastructure/useApi.ts';

export function useFocusedTask(id: () => string) {
    const task = ref<Task | null>(null);
    const subtasks = ref<Task[] | null>(null);
    const siblings = ref<Task[] | null>(null);
    const failure = ref<'missing' | 'error' | null>(null);

    function fail(asked: string) {
        return (error: unknown) => {
            if (asked === id()) failure.value = error instanceof ApiError && error.status === 404 ? 'missing' : 'error';
        };
    }

    function loadSiblings(parentId: string | null | undefined) {
        if (parentId) loadSubtasks(parentId, siblings).catch(fail(id()));
    }

    function load() {
        const asked = id();
        const known = task.value?.parentId;
        failure.value = null;
        Promise.all([loadTask(asked, task), loadSubtasks(asked, subtasks)]).catch(fail(asked));
        loadSiblings(known);
    }

    watch(() => task.value?.parentId, loadSiblings, { flush: 'sync' });

    watch(id, () => {
        task.value = null;
        subtasks.value = null;
        siblings.value = null;
        load();
    }, { immediate: true });

    const ownSiblings = computed(() => (siblings.value?.every((sibling) => sibling.parentId === task.value?.parentId) ? siblings.value : null));
    const ready = computed(() => task.value !== null && subtasks.value !== null && (!task.value.parentId || ownSiblings.value !== null));
    const step = computed(() => nextStep(subtasks.value ?? []));
    const current = computed(() => step.value ?? task.value);
    const progress = computed(() => ({ done: (subtasks.value ?? []).filter((subtask) => subtask.done).length, total: (subtasks.value ?? []).length }));
    const parent = computed(() => (task.value?.parentId ? { id: task.value.parentId, title: task.value.parentTitle } : task.value));
    const parentSteps = computed(() => (task.value?.parentId ? ownSiblings.value : subtasks.value) ?? []);
    const lastOpenStep = computed(() => parent.value !== null && parentSteps.value.filter((subtask) => !subtask.done).length === 1);

    return { task, failure, load, ready, step, current, progress, parent, lastOpenStep };
}
