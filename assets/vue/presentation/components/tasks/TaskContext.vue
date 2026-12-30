<script setup lang="ts">
import type { Task } from '../../../domain/tasks/task.ts';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useProjects } from '../../../application/useProjects.ts';

const props = defineProps<{
    task: Task;
}>();

const { t } = useI18n();
const projects = useProjects();
const project = computed(() => props.task.projectId ? projects.byId.value.get(props.task.projectId) : undefined);
</script>

<template>
    <p v-if="task.parentId" class="task-context">{{ t('focus.stepOf', { title: task.parentTitle }) }}</p>
    <p v-else class="task-context">
        <span class="task-context__dot" :style="{ '--tone': project ? `var(--project-${project.color})` : 'var(--color-subtle)' }" aria-hidden="true" />
        {{ task.projectId ? project?.name ?? t('allTasks.unknownProject') : t('nav.inbox') }}
    </p>
</template>

<style scoped>
.task-context { display: flex; align-items: center; gap: var(--space-2); margin: 0; color: var(--color-muted); overflow-wrap: anywhere; }
.task-context__dot { flex-shrink: 0; width: 0.625rem; height: 0.625rem; border-radius: 50%; background: var(--tone); }
</style>
