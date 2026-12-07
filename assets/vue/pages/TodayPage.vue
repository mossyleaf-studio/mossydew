<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import PageSection from '../components/ui/PageSection.vue';
import DayBudget from '../components/tasks/DayBudget.vue';
import BrainDumpButton from '../components/tasks/BrainDumpButton.vue';
import FreshStartSheet from '../components/tasks/FreshStartSheet.vue';
import TaskComposer from '../components/tasks/TaskComposer.vue';
import TaskList from '../components/tasks/TaskList.vue';
import { adhdMode } from '../composables/useAdhdMode.js';
import { useApi } from '../composables/useApi.js';
import { useDates } from '../composables/useDates.js';
import { useTaskActions } from '../composables/useTaskActions.js';

const { t } = useI18n();
const api = useApi();
const dates = useDates();
const actions = useTaskActions();

const earlierOpen = ref(false);
const freshStart = ref(false);
const freshRunning = ref(false);
const header = ref(null);
const freshButton = ref(null);
const view = ref(null);
api.load('/api/tasks/today', view);

const open = computed(() => (view.value?.today ?? []).filter((task) => !task.done));
const subtitle = computed(() => {
    if (!view.value) return null;
    return `${dates.long(view.value.date)} · ${t('today.left', open.value.length)}`;
});
const empty = computed(() => view.value && !view.value.today.length && !view.value.earlier.length && !view.value.done.length);

watch(() => view.value?.earlier.length, (count) => {
    if (!count) earlierOpen.value = false;
});

async function placeFocus(event = null) {
    const back = !freshRunning.value && view.value?.earlier.length > 0;
    if (event && back) return;
    event?.preventDefault();
    await nextTick();
    (back ? freshButton.value.$el : header.value.title).focus();
}

watch(freshRunning, (running) => {
    if (!running && [document.body, header.value?.title].includes(document.activeElement)) placeFocus();
});
</script>

<template>
    <div class="page">
        <PageHeader ref="header" :title="t('today.title')" :subtitle="subtitle" />
        <TaskComposer :defaults="{ plan: 'today' }" :placeholder="t('today.composer')" />
        <template v-if="view">
            <DayBudget :tasks="view.today" :date="view.date" />
            <EmptyState v-if="empty" :title="t('today.empty.title')" :hint="t('today.empty.hint')" />
            <TaskList v-else-if="view.today.length" :tasks="view.today" :show-planned="false" />
            <template v-if="view.earlier.length">
                <PageSection v-if="adhdMode" v-model:open="earlierOpen" :title="t('today.adhd.waiting')" :count="view.earlier.length">
                    <template #actions>
                        <BaseButton ref="freshButton" variant="secondary" class="today__fresh-start" :loading="freshRunning" @click="freshStart = true">{{ t('today.adhd.freshStart') }}</BaseButton>
                    </template>
                    <TaskList :tasks="view.earlier" />
                </PageSection>
                <PageSection v-else :title="t('today.earlier')" :count="view.earlier.length">
                    <template #actions>
                        <BaseButton variant="secondary" @click="actions.moveOverdueToToday()">{{ t('today.moveAll') }}</BaseButton>
                    </template>
                    <TaskList :tasks="view.earlier" />
                </PageSection>
            </template>
            <PageSection v-if="view.done.length" :title="t('today.done')" :count="view.done.length">
                <TaskList :tasks="view.done" :sorted="false" :show-planned="false" />
            </PageSection>
            <FreshStartSheet v-if="adhdMode" v-model:open="freshStart" v-model:running="freshRunning" :tasks="view.earlier" @close-auto-focus="placeFocus" />
        </template>
        <BrainDumpButton v-if="adhdMode" />
    </div>
</template>

<style scoped>
.today__fresh-start.button { min-height: 2.75rem; }
</style>
