<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import PageSection from '../components/ui/PageSection.vue';
import TaskList from '../components/tasks/TaskList.vue';
import { useDates } from '../../application/useDates.ts';
import { useDoneTasks } from '../../application/useDoneTasks.ts';

const { t } = useI18n();
const dates = useDates();
const { first, days, older, loadingOlder, showOlder } = useDoneTasks();

const subtitle = computed(() => (first.value ? t('done.subtitle', first.value.days.reduce((sum, day) => sum + day.tasks.length, 0)) : null));

function heading(day: string) {
    const relative = dates.relative(day);
    return relative === 'today' || relative === 'yesterday' ? t(`tasks.days.${relative}`) : dates.long(day);
}
</script>

<template>
    <div class="page">
        <PageHeader :title="t('done.title')" :subtitle="subtitle" />
        <template v-if="first">
            <EmptyState v-if="!days.length" :title="t(older ? 'done.quiet.title' : 'done.empty.title')" :hint="t(older ? 'done.quiet.hint' : 'done.empty.hint')" />
            <PageSection v-for="day in days" :key="day.date" :title="heading(day.date)" :count="day.tasks.length">
                <TaskList :tasks="day.tasks" :sorted="false" :show-planned="false" :nestable="false" />
            </PageSection>
            <BaseButton v-if="older" class="done__older" variant="secondary" :loading="loadingOlder" @click="showOlder">{{ t('done.older') }}</BaseButton>
        </template>
    </div>
</template>

<style scoped>
.done__older { align-self: center; }
</style>
