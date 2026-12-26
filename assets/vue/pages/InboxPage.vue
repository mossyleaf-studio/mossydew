<script setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { ListChecks } from '../icons.js';
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import BrainDumpButton from '../components/tasks/BrainDumpButton.vue';
import SelectToggle from '../components/tasks/SelectToggle.vue';
import TaskComposer from '../components/tasks/TaskComposer.vue';
import TaskList from '../components/tasks/TaskList.vue';
import { adhdMode } from '../composables/useAdhdMode.js';
import { useApi } from '../composables/useApi.js';
import { sortQueue } from '../tasks/sortQueue.js';

const { t } = useI18n();
const router = useRouter();
const tasks = ref(null);
useApi().load('/api/tasks/inbox', tasks);

const sortable = computed(() => tasks.value !== null && sortQueue(tasks.value).length > 0);
</script>

<template>
    <div class="page">
        <PageHeader :title="t('inbox.title')" :subtitle="t('inbox.subtitle')">
            <template v-if="adhdMode || sortable" #default>
                <SelectToggle :available="tasks?.some((task) => !task.done) ?? false" />
                <BaseButton v-if="sortable" variant="secondary" class="inbox__sort" @click="router.push({ name: 'inbox-sort' })"><ListChecks size="1rem" aria-hidden="true" />{{ t('inbox.sort.open') }}</BaseButton>
                <BrainDumpButton v-if="adhdMode" header />
            </template>
        </PageHeader>
        <TaskComposer />
        <template v-if="tasks">
            <EmptyState v-if="!tasks.length" :title="t('inbox.empty.title')" :hint="t('inbox.empty.hint')" />
            <TaskList v-else :tasks="tasks" :show-project="false" />
        </template>
        <BrainDumpButton v-if="adhdMode" />
    </div>
</template>

<style scoped>
.inbox__sort.button { min-height: 2.75rem; }
</style>
