<script setup lang="ts">
import LoadFailure from '../components/ui/LoadFailure.vue';
import { failedLoads, useRequest } from '../../application/useLoad.ts';
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { Pencil, Trash2 } from '../icons.ts';
import { useI18n } from 'vue-i18n';
import BaseButton from '../components/ui/BaseButton.vue';
import ConfirmButton from '../components/ui/ConfirmButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import PageSection from '../components/ui/PageSection.vue';
import ProjectEditor from '../components/projects/ProjectEditor.vue';
import SelectToggle from '../components/tasks/SelectToggle.vue';
import TaskComposer from '../components/tasks/TaskComposer.vue';
import TaskList from '../components/tasks/TaskList.vue';
import { ApiError, useApi } from '../../infrastructure/useApi.ts';
import { useProjects } from '../../application/useProjects.ts';
import { useToast } from '../../application/useToast.ts';
import type { Task } from '../../domain/tasks/task.ts';
import { describeError } from '../../application/describeError.ts';

const props = defineProps<{
    id: string;
}>();

const { t } = useI18n();
const router = useRouter();
const api = useApi();
const toast = useToast();
const projects = useProjects();
const tasks = ref<Task[] | null>(null);
const editing = ref(false);
const missing = ref(false);
const failure = ref<string | null>(null);
const removing = ref(false);
const retrying = ref(false);
const project = computed(() => projects.byId.value.get(props.id));
const tasksUrl = (id: string) => `/api/projects/${encodeURIComponent(id)}/tasks`;
const reason = (error: unknown) => (error instanceof ApiError && error.status ? describeError(error) : t('common.error'));
const isMissing = (error: unknown) => error instanceof ApiError && error.status === 404;
let tasksAnswer: Promise<Task[] | null> | undefined;

const tasksLoad = useRequest(async () => {
    const id = props.id;
    const gone = (error: unknown) => {
        if (id === props.id && isMissing(error)) missing.value = true;
    };
    tasksAnswer = api.load(tasksUrl(id), tasks, gone);
    try {
        await tasksAnswer;
    } catch (error) {
        gone(error);
        if (!isMissing(error)) throw error;
    }
}, () => tasks.value !== null);

watch(() => props.id, () => {
    tasks.value = null;
    missing.value = false;
    failure.value = null;
    tasksLoad.reset();
    void tasksLoad.retry();
}, { immediate: true });

async function find(id: string) {
    try {
        const [list] = await Promise.all([projects.reload(), tasks.value ?? tasksAnswer]);
        if (id !== props.id) return;
        failure.value = null;
        if (!list.some((listed) => listed.id === id)) missing.value = true;
    } catch (error) {
        if (id !== props.id) return;
        if (isMissing(error)) missing.value = true;
        else failure.value = reason(error);
    }
}

watch(() => (project.value || removing.value ? null : props.id), (id) => {
    if (id) void find(id);
}, { immediate: true });

async function retry() {
    retrying.value = true;
    await Promise.all([...failedLoads().filter((load) => load !== tasksLoad).map((load) => load.retry()), tasksLoad.retry()]);
    await find(props.id);
    retrying.value = false;
}

const open = computed(() => (tasks.value ?? []).filter((task) => !task.done));
const done = computed(() => (tasks.value ?? []).filter((task) => task.done));
const moving = computed(() => (tasks.value ? open.value.length : project.value?.openTasks));

async function remove() {
    if (!project.value) return;
    const { name } = project.value;
    const moved = moving.value;
    removing.value = true;
    try {
        await projects.remove(props.id);
        toast.success(t(moved ? 'projects.deletedMoved' : 'projects.deleted', { name }));
        router.push('/');
    } catch (error) {
        removing.value = false;
        toast.error(describeError(error));
    }
}
</script>

<template>
    <div v-if="missing" class="page">
        <EmptyState :title="t('projects.missing')">
            <BaseButton @click="router.push('/projects')">{{ t('nav.allProjects') }}</BaseButton>
        </EmptyState>
    </div>
    <div v-else-if="project" class="page">
        <PageHeader :title="project.name" :subtitle="tasks ? t('projects.left', open.length) : '\u00a0'" :tone="`var(--project-${project.color})`">
            <SelectToggle :available="tasks ? open.length > 0 : project.openTasks > 0" />
            <ConfirmButton variant="danger-text" :icon="Trash2" :label="t('projects.delete')" :title="t('projects.deleteTitle', { name: project.name })" :consequence="moving ? t('projects.deleteMoves', { count: moving }, moving) : undefined" :message="t('projects.deleteMessage')" :confirm-label="t('projects.delete')" @confirm="remove" />
            <BaseButton variant="secondary" @click="editing = true"><Pencil size="1rem" aria-hidden="true" />{{ t('projects.edit') }}</BaseButton>
        </PageHeader>
        <TaskComposer :defaults="{ projectId: id }" :placeholder="t('projects.composer', { name: project.name })" />
        <template v-if="tasks">
            <EmptyState v-if="!tasks.length" :title="t('projects.empty.title')" :hint="t('projects.empty.hint')" />
            <TaskList v-if="open.length" :tasks="open" :show-project="false" />
            <PageSection v-if="done.length" :title="t('projects.done')" :count="done.length">
                <TaskList :tasks="done" :show-project="false" :show-planned="false" />
            </PageSection>
        </template>
        <ProjectEditor v-model:open="editing" :project="project" />
    </div>
    <div v-else-if="failure" class="page">
        <LoadFailure :title="t('projects.unavailable')" :hint="failure" :loading="retrying" @retry="retry">
            <BaseButton variant="secondary" @click="router.push('/projects')">{{ t('nav.allProjects') }}</BaseButton>
        </LoadFailure>
    </div>
</template>

<style scoped>
:deep(.page-header__text) { min-width: min(10rem, 100%); }
:deep(.page-header__actions) { margin-inline-start: auto; }
</style>
