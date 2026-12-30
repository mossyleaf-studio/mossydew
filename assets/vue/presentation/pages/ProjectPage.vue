<script setup lang="ts">
import LoadFailure from '../components/ui/LoadFailure.vue';
import { ref } from 'vue';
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
import { useOpenProject } from '../../application/useOpenProject.ts';

const props = defineProps<{
    id: string;
}>();

const { t } = useI18n();
const router = useRouter();
const { project, tasks, open, done, moving, missing, failure, retrying, retry, remove } = useOpenProject(() => props.id);
const editing = ref(false);

async function removeProject() {
    if (await remove()) router.push('/');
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
            <ConfirmButton variant="danger-text" :icon="Trash2" :label="t('projects.delete')" :title="t('projects.deleteTitle', { name: project.name })" :consequence="moving ? t('projects.deleteMoves', { count: moving }, moving) : undefined" :message="t('projects.deleteMessage')" :confirm-label="t('projects.delete')" @confirm="removeProject" />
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
