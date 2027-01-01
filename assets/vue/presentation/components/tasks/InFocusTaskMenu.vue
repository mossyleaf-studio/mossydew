<script setup lang="ts">
import type { Task } from '../../../domain/tasks/task.ts';
import TaskMenu from './TaskMenu.vue';
import { useTaskChanges } from '../../../application/useTaskChanges.ts';
import { useTaskEditor } from '../../../application/useTaskEditor.ts';

defineProps<{
    task: Task;
    disabled: boolean;
    removed: (id: string) => void;
}>();

const editor = useTaskEditor();
const changes = useTaskChanges();
</script>

<template>
    <TaskMenu in-focus :task="task" :disabled="disabled" :removed="removed" @edit="editor.edit(task, { onDeleted: removed })" @classify="(quadrant) => changes.classify(task, quadrant)" @promote="changes.promote(task)" />
</template>
