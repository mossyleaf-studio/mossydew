import { computed, ref, watch } from 'vue';
import { loadProjectTasks } from '../infrastructure/api/projects.ts';
import { ApiError } from '../infrastructure/apiShapes.ts';
import { t } from '../i18n/index.ts';
import { failedLoads, useRequest } from './useLoad.ts';
import { useProjects } from './useProjects.ts';
import { useToast } from './useToast.ts';
import { describeError } from './describeError.ts';
import type { Task } from '../domain/tasks/task.ts';

const reason = (error: unknown) => (error instanceof ApiError && error.status ? describeError(error) : t('common.error'));
const isMissing = (error: unknown) => error instanceof ApiError && error.status === 404;

export function useOpenProject(openedId: () => string) {
    const toast = useToast();
    const projects = useProjects();
    const tasks = ref<Task[] | null>(null);
    const missing = ref(false);
    const failure = ref<string | null>(null);
    const removing = ref(false);
    const retrying = ref(false);
    const project = computed(() => projects.byId.value.get(openedId()));
    let tasksAnswer: Promise<Task[] | null> | undefined;

    const tasksLoad = useRequest(async () => {
        const id = openedId();
        const gone = (error: unknown) => {
            if (id === openedId() && isMissing(error)) missing.value = true;
        };
        tasksAnswer = loadProjectTasks(id, tasks, gone);
        try {
            await tasksAnswer;
        } catch (error) {
            gone(error);
            if (!isMissing(error)) throw error;
        }
    }, () => tasks.value !== null);

    watch(openedId, () => {
        tasks.value = null;
        missing.value = false;
        failure.value = null;
        tasksLoad.reset();
        void tasksLoad.retry();
    }, { immediate: true });

    async function find(id: string) {
        try {
            const [list] = await Promise.all([projects.reload(), tasks.value ?? tasksAnswer]);
            if (id !== openedId()) return;
            failure.value = null;
            if (!list.some((listed) => listed.id === id)) missing.value = true;
        } catch (error) {
            if (id !== openedId()) return;
            if (isMissing(error)) missing.value = true;
            else failure.value = reason(error);
        }
    }

    watch(() => (project.value || removing.value ? null : openedId()), (id) => {
        if (id) void find(id);
    }, { immediate: true });

    async function retry() {
        retrying.value = true;
        await Promise.all([...failedLoads().filter((load) => load !== tasksLoad).map((load) => load.retry()), tasksLoad.retry()]);
        await find(openedId());
        retrying.value = false;
    }

    const open = computed(() => (tasks.value ?? []).filter((task) => !task.done));
    const done = computed(() => (tasks.value ?? []).filter((task) => task.done));
    const moving = computed(() => (tasks.value ? open.value.length : project.value?.openTasks));

    async function remove() {
        if (!project.value) return false;
        const { name } = project.value;
        const moved = moving.value;
        removing.value = true;
        try {
            await projects.remove(openedId());
            toast.success(t(moved ? 'projects.deletedMoved' : 'projects.deleted', { name }));
            return true;
        } catch (error) {
            removing.value = false;
            toast.error(describeError(error));
            return false;
        }
    }

    return { project, tasks, open, done, moving, missing, failure, retrying, retry, remove };
}
