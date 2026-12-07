<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { ChevronRight } from '../icons.js';
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import PageSection from '../components/ui/PageSection.vue';
import LowEnergyChip from '../components/tasks/LowEnergyChip.vue';
import DayBudget from '../components/tasks/DayBudget.vue';
import BrainDumpButton from '../components/tasks/BrainDumpButton.vue';
import FreshStartSheet from '../components/tasks/FreshStartSheet.vue';
import NextUpCard from '../components/tasks/NextUpCard.vue';
import WrapUpDay from '../components/tasks/WrapUpDay.vue';
import TaskComposer from '../components/tasks/TaskComposer.vue';
import TaskList from '../components/tasks/TaskList.vue';
import { adhdMode } from '../composables/useAdhdMode.js';
import { useApi } from '../composables/useApi.js';
import { useDates } from '../composables/useDates.js';
import { useTaskActions } from '../composables/useTaskActions.js';
import { calmToday } from '../tasks/calmToday.js';
import { shownEntry, swapTo } from '../tasks/nextUp.js';

const { t } = useI18n();
const api = useApi();
const dates = useDates();
const actions = useTaskActions();
const router = useRouter();

const earlierOpen = ref(false);
const freshStart = ref(false);
const freshRunning = ref(false);
const header = ref(null);
const freshButton = ref(null);
const view = ref(null);
api.load('/api/tasks/today', view);

const open = computed(() => (view.value?.today ?? []).filter((task) => !task.done));
const calm = computed(() => adhdMode.value && Array.isArray(view.value?.next));
const shownId = ref(null);
const lowEnergy = ref(false);
watch(() => view.value?.lowEnergy, (on) => { lowEnergy.value = on === true; shownId.value = null; }, { immediate: true });
const entry = computed(() => (calm.value ? shownEntry(view.value.next, shownId.value) : null));
const calmList = computed(() => calm.value && calmToday(view.value.today, entry.value?.task ?? null, view.value.date));
const inboxButton = ref(null);

watch(entry, (shown) => { shownId.value = shown?.task.id ?? null; }, { immediate: true });

watch(entry, (now, before) => {
    if (before && !now && calm.value) inboxButton.value?.$el.focus();
}, { flush: 'post' });

const subtitle = computed(() => {
    if (!view.value) return null;
    if (calm.value) return dates.long(view.value.date);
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

async function titleAfterWrapUp() {
    await nextTick();
    if ([document.body, null].includes(document.activeElement)) header.value.title.focus();
}

watch(freshRunning, (running) => {
    if (!running && [document.body, header.value?.title].includes(document.activeElement)) placeFocus();
});
</script>

<template>
    <div class="page">
        <PageHeader ref="header" :title="t('today.title')" :subtitle="subtitle"><template v-if="adhdMode" #default><LowEnergyChip v-if="calm" v-model="lowEnergy" /><BrainDumpButton header /></template></PageHeader>
        <p v-if="calm" aria-live="polite" :class="['today__low-energy', { 'visually-hidden': !lowEnergy }]">{{ lowEnergy ? t('today.lowEnergy.line') : '' }}</p>
        <template v-if="entry">
            <NextUpCard :entry="entry" :today="view.date" :swappable="view.next.length > 1" @swap="shownId = swapTo(view.next, entry.task.id)" />
            <p v-if="view.done.length" class="today__done-line">{{ t('today.next.doneToday', view.done.length) }}</p>
        </template>
        <TaskComposer :defaults="{ plan: 'today' }" :placeholder="t('today.composer')" />
        <template v-if="view">
            <DayBudget :tasks="view.today" :date="view.date" :low-energy="lowEnergy" :next-id="entry?.task.id ?? null" />
            <EmptyState v-if="calm && !entry" :title="t(view.done.length ? 'today.next.empty.clear' : 'today.empty.title')" :hint="view.done.length ? t('today.next.empty.done', view.done.length) : t('today.next.empty.hint')">
                <BaseButton ref="inboxButton" variant="secondary" class="today__inbox" @click="router.push('/inbox')">{{ t('today.next.empty.inbox') }}</BaseButton>
            </EmptyState>
            <EmptyState v-else-if="empty" :title="t('today.empty.title')" :hint="t('today.empty.hint')" />
            <template v-else-if="calm">
                <TaskList v-if="calmList.visible.length" :tasks="calmList.visible" :show-planned="false" />
                <CollapsibleRoot v-if="calmList.foldedCount" class="today__fold">
                    <CollapsibleTrigger class="today__more"><ChevronRight size="1rem" aria-hidden="true" />{{ t('today.next.more', { count: calmList.foldedCount }) }}</CollapsibleTrigger>
                    <CollapsibleContent><TaskList :tasks="calmList.folded" :show-planned="false" /></CollapsibleContent>
                </CollapsibleRoot>
                <WrapUpDay :tasks="view.today" :date="view.date" @done="titleAfterWrapUp" />
            </template>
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
.today__fresh-start.button, .today__inbox.button { min-height: 2.75rem; }
.today__done-line, .today__low-energy { margin: 0; color: var(--color-muted); font-size: var(--font-size-sm); }
.today__fold { display: flex; flex-direction: column; gap: var(--space-2); }
.today__more { display: inline-flex; align-items: center; gap: var(--space-1); width: 100%; min-height: 2.75rem; padding: 0; border: none; background: none; color: var(--color-muted); cursor: pointer; }
.today__more[data-state="open"] svg { transform: rotate(90deg); }
</style>
