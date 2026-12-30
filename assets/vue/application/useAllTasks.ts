import { computed, ref } from 'vue';
import { overview } from '../domain/tasks/overview.ts';
import type { Task } from '../domain/tasks/task.ts';
import { loadMatrix } from '../infrastructure/api/tasks.ts';
import { useLoad } from './useLoad.ts';
import { useProjects } from './useProjects.ts';

export function useAllTasks() {
    const { projects } = useProjects();
    const tasks = ref<Task[] | null>(null);
    useLoad(loadMatrix, tasks);

    const view = computed(() => overview(tasks.value ?? [], projects.value));

    return { tasks, view };
}
