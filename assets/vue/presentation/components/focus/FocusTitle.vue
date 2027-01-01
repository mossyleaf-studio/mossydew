<script setup lang="ts">
import type { Task } from '../../../domain/tasks/task.ts';
import { useTemplateRef } from 'vue';
import InFocusTaskMenu from '../tasks/InFocusTaskMenu.vue';

defineProps<{
    task: Task;
    disabled: boolean;
    removed: (id: string) => void;
}>();

const heading = useTemplateRef('heading');

defineExpose({ focus: () => heading.value?.focus({ preventScroll: true }) });
</script>

<template>
    <div class="focus__heading">
        <h1 ref="heading" tabindex="-1" class="focus__title">{{ task.title }}</h1>
        <InFocusTaskMenu :task="task" :disabled="disabled" :removed="removed" />
    </div>
</template>

<style scoped>
.focus__heading { display: flex; align-items: flex-start; gap: var(--space-2); }
.focus__heading :deep(.task-menu__trigger) { flex: none; }
.focus__title { flex: 1; min-width: 0; margin: 0; font-family: var(--font-display); font-weight: var(--font-display-weight); font-size: 2rem; overflow-wrap: anywhere; }
.focus__title:focus { outline: none; }
</style>
