<script setup lang="ts">
import { useLoad } from '../../application/useLoad.ts';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { ListChecks } from '../icons.ts';
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import BrainDumpButton from '../components/tasks/BrainDumpButton.vue';
import SelectToggle from '../components/tasks/SelectToggle.vue';
import TaskComposer from '../components/tasks/TaskComposer.vue';
import TaskList from '../components/tasks/TaskList.vue';
import { queueToSort } from '../../application/useSortQueue.ts';
import type { Task } from '../../domain/tasks/task.ts';

const { t } = useI18n();
const router = useRouter();
const tasks = ref<Task[] | null>(null);
useLoad('/api/tasks/inbox', tasks);

const sortable = computed(() => tasks.value !== null && queueToSort(tasks.value).length > 0);
</script>

<template>
    <div class="page">
        <PageHeader :title="t('inbox.title')" :subtitle="t('inbox.subtitle')">
            <SelectToggle :available="tasks?.some((task) => !task.done) ?? false" />
            <BaseButton v-if="sortable" variant="secondary" @click="router.push({ name: 'inbox-sort' })"><ListChecks size="1rem" aria-hidden="true" />{{ t('inbox.sort.open') }}</BaseButton>
            <BrainDumpButton header />
        </PageHeader>
        <TaskComposer />
        <template v-if="tasks">
            <EmptyState v-if="!tasks.length" :title="t('inbox.empty.title')" :hint="t('inbox.empty.hint')" />
            <TaskList v-else :tasks="tasks" :show-project="false" />
        </template>
        <BrainDumpButton />
    </div>
</template>
