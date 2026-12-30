<script setup lang="ts">
import type { Task } from '../../../domain/tasks/task.ts';
import { computed, effectScope, nextTick, ref, watch, type EffectScope } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseModal from '../ui/BaseModal.vue';
import { useApi } from '../../../infrastructure/useApi.ts';
import { useParentSheet } from '../../../application/useParentSheet.ts';
import { useProjects } from '../../../application/useProjects.ts';
import { useTaskChanges } from '../../../application/useTaskChanges.ts';
import { useToast } from '../../../application/useToast.ts';
import { parentChoices } from '../../../domain/tasks/overview.ts';
import { ignoreWhenUnavailable } from '../../composables/unavailableClick.ts';
import { describeError } from '../../../application/describeError.ts';

const { t } = useI18n();
const api = useApi();
const sheet = useParentSheet();
const { projects } = useProjects();
const changes = useTaskChanges();
const toast = useToast();
const tasks = ref<Task[] | null>(null);
const error = ref<string | null>(null);
const nesting = ref(false);
let scope: EffectScope | null = null;

const open = computed({
    get: () => sheet.state.task !== null,
    set: (value) => {
        if (!value) sheet.close();
    },
});
const groups = computed(() => (tasks.value && sheet.state.task ? parentChoices(sheet.state.task, tasks.value, projects.value) : []));
const name = (group: (typeof groups.value)[number]) => (group.id === null ? t('nav.inbox') : group.project?.name ?? t('allTasks.unknownProject'));

watch(() => sheet.state.task, (task) => {
    scope?.stop();
    scope = null;
    tasks.value = null;
    error.value = null;
    if (!task) return;
    scope = effectScope();
    scope.run(() => api.load('/api/matrix', tasks))?.catch((failure) => {
        error.value = describeError(failure) || t('common.error');
    });
});

watch(tasks, async (loaded) => {
    if (!loaded) return;
    await nextTick();
    const active = document.activeElement;
    if (active?.matches('.modal__close, [role="dialog"], body')) document.querySelector<HTMLElement>('.parent-sheet__choice')?.focus();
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
</script>

<template>
    <BaseModal v-model:open="open" :title="t('tasks.menu.nest')">
        <p v-if="error" class="parent-sheet__note">{{ error }}</p>
        <p v-else-if="!tasks" class="parent-sheet__note">{{ t('tasks.subtasks.pick.loading') }}</p>
        <p v-else-if="!groups.length" class="parent-sheet__note">{{ t('tasks.subtasks.pick.empty') }}</p>
        <template v-else>
            <p class="parent-sheet__task">{{ sheet.state.task?.title }}</p>
            <section v-for="group in groups" :key="group.id ?? 'inbox'" class="parent-sheet__group">
                <h3 class="parent-sheet__name" :style="group.project ? { '--project': `var(--project-${group.project.color})` } : undefined">{{ name(group) }}</h3>
                <ul class="parent-sheet__list">
                    <li v-for="{ task } in group.entries" :key="task.id">
                        <button type="button" class="parent-sheet__choice" :aria-disabled="nesting || undefined" @click.capture="ignoreWhenUnavailable" @click="pick(task)">{{ task.title }}</button>
                    </li>
                </ul>
            </section>
        </template>
    </BaseModal>
</template>

<style scoped>
.parent-sheet__task, .parent-sheet__note { margin: 0; color: var(--color-muted); overflow-wrap: anywhere; }
.parent-sheet__group { display: flex; flex-direction: column; gap: var(--space-1); }
.parent-sheet__name { --project: var(--color-border-strong); display: flex; align-items: center; gap: var(--space-2); margin: 0; font-family: var(--font-body); font-size: var(--font-size-sm); font-weight: 700; }
.parent-sheet__name::before { content: ""; flex-shrink: 0; width: 0.625rem; height: 0.625rem; border-radius: 50%; background: var(--project); }
.parent-sheet__list { display: flex; flex-direction: column; margin: 0; padding: 0; list-style: none; }
.parent-sheet__choice { width: 100%; min-height: 2.75rem; padding: var(--space-2) var(--space-3); border: none; border-radius: var(--radius-inner); background: none; color: var(--color-ink); text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.parent-sheet__choice:is(:hover, :active):not([aria-disabled="true"]) { background: var(--color-hover); }
.parent-sheet__choice[aria-disabled="true"] { color: var(--color-subtle); cursor: default; }
</style>
