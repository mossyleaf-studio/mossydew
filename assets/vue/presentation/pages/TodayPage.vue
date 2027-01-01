<script setup lang="ts">
import SectionFailure from '../components/ui/SectionFailure.vue';
import { useNow } from '../composables/useNow.ts';
import { computed, nextTick, ref, watch } from 'vue';
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { ChevronRight } from '../icons.ts';
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import PageSection from '../components/ui/PageSection.vue';
import LowEnergyChip from '../components/tasks/LowEnergyChip.vue';
import DayBudget from '../components/tasks/DayBudget.vue';
import BrainDumpButton from '../components/tasks/BrainDumpButton.vue';
import FreshStartSheet from '../components/tasks/FreshStartSheet.vue';
import SelectToggle from '../components/tasks/SelectToggle.vue';
import NextUpCard from '../components/tasks/NextUpCard.vue';
import TodayPickCard from '../components/tasks/TodayPickCard.vue';
import WrapUpDay from '../components/tasks/WrapUpDay.vue';
import TaskComposer from '../components/tasks/TaskComposer.vue';
import TaskList from '../components/tasks/TaskList.vue';
import { adhdMode } from '../../application/useAdhdMode.ts';
import { useDates } from '../../application/useDates.ts';
import { focusPlaced } from '../composables/useKeptFocus.ts';
import { useTaskEditor } from '../../application/useTaskEditor.ts';
import { useTaskPlanning } from '../../application/useTaskPlanning.ts';
import { useToday } from '../../application/useToday.ts';
import { useTodayPick } from '../../application/useTodayPick.ts';
import type { Task } from '../../domain/tasks/task.ts';

const { t } = useI18n();
const dates = useDates();
const planner = useTaskPlanning();
const editor = useTaskEditor();
const router = useRouter();

const earlierOpen = ref(false);
const freshStart = ref(false);
const freshRunning = ref(false);
const header = ref<InstanceType<typeof PageHeader> | null>(null);
const freshButton = ref<InstanceType<typeof BaseButton> | null>(null);
const now = useNow();
const { view, calm, lowEnergy, entry, running, card, calmList, swap, choose, pickable } = useToday(now);

const open = computed(() => (view.value?.today ?? []).filter((task) => !task.done));
const clear = computed(() => calm.value && !entry.value);
const { load: suggestion, ready, candidate, sortable, skip } = useTodayPick(clear, computed(() => view.value?.date));
const inbox = computed(() => (sortable.value ? { path: '/inbox/sort', label: t('inbox.sort.title') } : { path: '/inbox', label: t('today.next.empty.inbox') }));
const inboxButton = ref<InstanceType<typeof BaseButton> | null>(null);
const pickCard = ref<InstanceType<typeof TodayPickCard> | null>(null);
const planning = ref(false);
const nextUp = ref<InstanceType<typeof NextUpCard> | null>(null);
const listed = computed(() => [...(view.value?.today ?? []), ...(view.value?.earlier ?? [])]);
const selectable = computed(() => (calmList.value
    ? Boolean(calmList.value.visible.length || calmList.value.folded.length || view.value?.earlier.length)
    : listed.value.some((task) => !task.done)));

async function focusStart() {
    await nextTick();
    nextUp.value?.start?.$el.focus();
}

function pick(task: Task) {
    choose(task);
    return focusStart();
}

async function planToday(task: Task) {
    planning.value = true;
    const planned = await planner.plan(task, 'today');
    planning.value = false;
    if (planned && choose(task)) await focusStart();
}

async function skipPick(id: string) {
    skip(id);
    if (candidate.value) return;
    await nextTick();
    inboxButton.value?.$el.focus();
}

async function postpone(task: Task) {
    const hadFocus = Boolean(document.activeElement?.closest('.task-row__actions'));
    if (await planner.postpone(task, listed.value) && hadFocus) {
        await nextTick();
        header.value?.title?.focus();
    }
}
const quick = computed(() => (calm.value ? { pickable, pick, postpone } : null));

async function focusClear() {
    await nextTick();
    const control = pickCard.value?.today ?? inboxButton.value;
    if (control) control.$el.focus();
    else header.value?.title?.focus();
}

function once(condition: () => boolean, then: () => void) {
    if (condition()) return then();
    const off = watch(condition, (met) => {
        if (!met) return;
        off();
        then();
    });
}

watch(entry, (now, before) => {
    if (!before || now || !calm.value) return;
    once(() => ready.value, focusClear);
}, { flush: 'post' });

watch(() => card.value !== null && !entry.value, (alone) => {
    if (alone || card.value || !calm.value) return;
    once(() => ready.value && !editor.state.open, async () => {
        await nextTick();
        if (!document.activeElement?.closest('#main *')) focusClear();
    });
});

const subtitle = computed(() => {
    if (!view.value) return null;
    if (calm.value) return dates.long(view.value.date);
    return `${dates.long(view.value.date)} · ${t('today.left', open.value.length)}`;
});
const empty = computed(() => view.value && !view.value.today.length && !view.value.earlier.length && !view.value.done.length);

watch(() => view.value?.earlier.length, (count) => {
    if (!count) earlierOpen.value = false;
});

async function placeFocus(event: Event | null = null) {
    const back = !freshRunning.value && Boolean(view.value?.earlier.length);
    if (event && back) return;
    event?.preventDefault();
    await nextTick();
    (back ? freshButton.value?.$el : header.value?.title)?.focus();
}

async function titleAfterWrapUp() {
    await nextTick();
    if (!document.activeElement?.closest('input, textarea, [role="dialog"]')) header.value?.title?.focus();
}

watch(freshRunning, (running) => {
    if (!running && (!focusPlaced() || document.activeElement === header.value?.title)) placeFocus();
});
</script>

<template>
    <div class="page">
        <PageHeader ref="header" :title="t('today.title')" :subtitle="subtitle"><SelectToggle :available="selectable" /><LowEnergyChip v-if="calm" v-model="lowEnergy" /><BrainDumpButton header /></PageHeader>
        <p v-if="calm" aria-live="polite" :class="['today__low-energy', { 'visually-hidden': !lowEnergy }]">{{ lowEnergy ? t('today.lowEnergy.line') : '' }}</p>
        <template v-if="view && card">
            <NextUpCard ref="nextUp" :entry="card" :timer="running?.timer ?? null" :now="now" :today="view.date" :listed="listed" :swappable="view.next !== null && view.next.length > 1" @swap="swap" />
            <p v-if="view.done.length" class="today__done-line">{{ t('today.next.doneToday', view.done.length) }}</p>
        </template>
        <template v-else-if="view && candidate">
            <p class="today__done-line">{{ t(view.done.length ? 'today.next.empty.clear' : 'today.empty.title') }}</p>
            <TodayPickCard ref="pickCard" :task="candidate" :today="view.date" :busy="planning" @today="planToday(candidate)" @skip="skipPick(candidate.id)" />
            <div class="today__pick-footer">
                <p v-if="view.done.length" class="today__done-line">{{ t('today.next.doneToday', view.done.length) }}</p>
                <BaseButton ref="inboxButton" variant="secondary" class="today__inbox" @click="router.push(inbox.path)">{{ inbox.label }}</BaseButton>
            </div>
        </template>
        <TaskComposer :defaults="{ plan: 'today' }" :placeholder="t('today.composer')" />
        <template v-if="view">
            <DayBudget :tasks="view.today" :date="view.date" :low-energy="lowEnergy" :next-id="card?.task.id ?? null" />
            <template v-if="calm && !entry">
                <SectionFailure v-if="suggestion.failure" :load="suggestion" :title="t('today.next.failed')" />
                <EmptyState v-else-if="ready && !candidate && !running" :title="t(view.done.length ? 'today.next.empty.clear' : 'today.empty.title')" :hint="view.done.length ? t('today.next.empty.done', view.done.length) : t('today.next.empty.hint')">
                    <BaseButton ref="inboxButton" variant="secondary" class="today__inbox" @click="router.push(inbox.path)">{{ inbox.label }}</BaseButton>
                </EmptyState>
            </template>
            <EmptyState v-else-if="empty" :title="t('today.empty.title')" :hint="t('today.empty.hint')" />
            <template v-else-if="calmList">
                <TaskList v-if="calmList.visible.length" :tasks="calmList.visible" :show-planned="false" :quick="quick" />
                <CollapsibleRoot v-if="calmList.foldedCount" class="today__fold">
                    <CollapsibleTrigger class="today__more"><ChevronRight size="1rem" aria-hidden="true" />{{ t('today.next.more', { count: calmList.foldedCount }) }}</CollapsibleTrigger>
                    <CollapsibleContent><TaskList :tasks="calmList.folded" :show-planned="false" :quick="quick" /></CollapsibleContent>
                </CollapsibleRoot>
                <WrapUpDay :tasks="view.today" :date="view.date" @done="titleAfterWrapUp" />
            </template>
            <TaskList v-else-if="view.today.length" :tasks="view.today" :show-planned="false" />
            <WrapUpDay v-if="!calm" :tasks="view.today" :date="view.date" @done="titleAfterWrapUp" />
            <template v-if="view.earlier.length">
                <PageSection v-if="adhdMode" v-model:open="earlierOpen" :title="t('today.adhd.waiting')" :count="view.earlier.length">
                    <template #actions>
                        <BaseButton ref="freshButton" variant="secondary" class="today__fresh-start" :loading="freshRunning" @click="freshStart = true">{{ t('today.adhd.freshStart') }}</BaseButton>
                    </template>
                    <TaskList :tasks="view.earlier" :quick="quick" />
                </PageSection>
                <PageSection v-else :title="t('today.earlier')" :count="view.earlier.length">
                    <template #actions>
                        <BaseButton variant="secondary" @click="planner.moveOverdueToToday()">{{ t('today.moveAll') }}</BaseButton>
                    </template>
                    <TaskList :tasks="view.earlier" />
                </PageSection>
            </template>
            <PageSection v-if="view.done.length" :title="t('today.done')" :count="view.done.length">
                <TaskList :tasks="view.done" :sorted="false" :show-planned="false" />
            </PageSection>
            <FreshStartSheet v-if="adhdMode" v-model:open="freshStart" v-model:running="freshRunning" :tasks="view.earlier" @close-auto-focus="placeFocus" />
        </template>
        <BrainDumpButton />
    </div>
</template>

<style scoped>
.today__fresh-start.button, .today__inbox.button { min-height: 2.75rem; }
.today__done-line, .today__low-energy { margin: 0; color: var(--color-muted); font-size: var(--font-size-sm); }
.today__pick-footer { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
.today__pick-footer .today__inbox { margin-inline-start: auto; }
.today__fold { display: flex; flex-direction: column; gap: var(--space-2); }
.today__more { display: inline-flex; align-items: center; gap: var(--space-1); width: 100%; min-height: 2.75rem; padding: 0; border: none; background: none; color: var(--color-muted); cursor: pointer; }
.today__more[data-state="open"] svg { transform: rotate(90deg); }
</style>
