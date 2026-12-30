import { computed, effectScope, ref, watch, type EffectScope } from 'vue';
import { useI18n } from 'vue-i18n';
import { parentChoices } from '../domain/tasks/overview.ts';
import type { Task } from '../domain/tasks/task.ts';
import { loadMatrix } from '../infrastructure/api/tasks.ts';
import { describeError } from './describeError.ts';
import { useParentSheet } from './useParentSheet.ts';
import { useProjects } from './useProjects.ts';
import { useTaskChanges } from './useTaskChanges.ts';
import { useToast } from './useToast.ts';

export function useParentChoices() {
    const { t } = useI18n();
    const sheet = useParentSheet();
    const { projects } = useProjects();
    const changes = useTaskChanges();
    const toast = useToast();
    const tasks = ref<Task[] | null>(null);
    const error = ref<string | null>(null);
    const nesting = ref(false);
    let scope: EffectScope | null = null;

    const groups = computed(() => (tasks.value && sheet.state.task ? parentChoices(sheet.state.task, tasks.value, projects.value) : []));

    watch(() => sheet.state.task, (task) => {
        scope?.stop();
        scope = null;
        tasks.value = null;
        error.value = null;
        if (!task) return;
        scope = effectScope();
        scope.run(() => loadMatrix(tasks))?.catch((failure) => {
            error.value = describeError(failure) || t('common.error');
        });
    });

    async function pick(parent: Task) {
        const task = sheet.state.task;
        if (!task) return;
        nesting.value = true;
        const nested = await changes.nest(task, parent);
        nesting.value = false;
        if (!nested) return;
        toast.success(t('tasks.subtasks.nested', { title: task.title, parent: parent.title }));
        sheet.close();
    }

    return { tasks, groups, error, nesting, pick };
}
