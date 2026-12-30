<script setup lang="ts">
import { useLoad } from '../../application/useLoad.ts';
import SectionFailure from '../components/ui/SectionFailure.vue';
import { useNow } from '../composables/useNow.ts';
import { computed, getCurrentScope, nextTick, ref, watch } from 'vue';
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
import { useApi } from '../../infrastructure/useApi.ts';
import { readPick, savePick } from '../../application/useNextPick.ts';
import { useDates } from '../../application/useDates.ts';
import { useFocusTimer } from '../../application/useFocusTimer.ts';
import { focusPlaced } from '../composables/useKeptFocus.ts';
import { useTaskPlanning } from '../../application/useTaskPlanning.ts';
import { useTodayPick } from '../../application/useTodayPick.ts';
import { calmToday } from '../../domain/tasks/calmToday.ts';
import { isOver } from '../../domain/focus/timer.ts';
import { entryFor, runningTask, shownEntry, swapTo } from '../../domain/tasks/nextUp.ts';
import type { Task } from '../../domain/tasks/task.ts';
import type { TodayView } from '../../domain/tasks/views.ts';

const { t } = useI18n();
const api = useApi();
const dates = useDates();
const planner = useTaskPlanning();
const router = useRouter();

const earlierOpen = ref(false);
const freshStart = ref(false);
const freshRunning = ref(false);
const header = ref<InstanceType<typeof PageHeader> | null>(null);
const freshButton = ref<InstanceType<typeof BaseButton> | null>(null);
const view = ref<TodayView | null>(null);
useLoad('/api/tasks/today', view);

const open = computed(() => (view.value?.today ?? []).filter((task) => !task.done));
const calm = computed(() => adhdMode.value && Array.isArray(view.value?.next));
const shownId = ref<string | null>(null);
const lowEnergy = ref(false);
watch(() => view.value?.lowEnergy, (on, before) => {
    lowEnergy.value = on === true;
    if (before !== undefined && view.value) savePick(view.value.date, null);
    shownId.value = before === undefined && view.value ? readPick(view.value.date) : null;
}, { immediate: true });
const entry = computed(() => (calm.value && view.value?.next ? shownEntry(view.value.next, shownId.value) : null));
const focusTimer = useFocusTimer();
focusTimer.restore();
const now = useNow();
const over = computed(() => focusTimer.timer.value !== null && isOver(focusTimer.timer.value, now.value));
const live = computed(() => (calm.value && focusTimer.timer.value && !over.value ? focusTimer.timer.value : null));
const fetched = ref<Task | null>(null);
const scope = getCurrentScope();
watch(() => live.value?.taskId, (id) => {
    if (!id || !view.value || runningTask(view.value, id)) return;
    scope?.run(() => api.load(`/api/tasks/${id}`, fetched).catch(() => {}));
}, { immediate: true });
const running = computed(() => {
    const found = live.value && view.value && (runningTask(view.value, live.value.taskId) ?? (fetched.value?.id === live.value.taskId ? fetched.value : null));
    return found && !found.done ? { task: found, timer: live.value } : null;
});
const card = computed(() => (running.value ? { task: running.value.task } : entry.value));
const calmList = computed(() => (calm.value && view.value ? calmToday(view.value.today, card.value?.task ?? null, view.value.date) : null));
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

function choose(id: string | null) {
    shownId.value = id;
    if (view.value) savePick(view.value.date, id);
}

const nextFor = (task: Task) => (view.value?.next ? entryFor(view.value.next, task) : null);
function pickable(task: Task) {
    const found = nextFor(task);
    return !running.value && found !== null && found.task.id !== entry.value?.task.id;
}

async function pick(task: Task) {
    const found = nextFor(task);
    if (found) choose(found.task.id);
    await nextTick();
    nextUp.value?.start?.$el.focus();
}

async function planToday(task: Task) {
    planning.value = true;
    const planned = await planner.plan(task, 'today');
    planning.value = false;
    if (planned && nextFor(task)) await pick(task);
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

watch(entry, (shown) => { shownId.value = shown?.task.id ?? null; }, { immediate: true });

async function focusClear() {
    await nextTick();
    (pickCard.value?.today ?? inboxButton.value)?.$el.focus();
}

watch(entry, (now, before) => {
    if (!before || now || !calm.value) return;
    if (ready.value) focusClear();
    else {
        const off = watch(ready, (on) => {
            if (!on) return;
            off();
            focusClear();
        });
    }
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
            <NextUpCard ref="nextUp" :entry="card" :timer="running?.timer ?? null" :now="now" :today="view.date" :listed="listed" :swappable="view.next !== null && view.next.length > 1" @swap="view?.next && choose(swapTo(view.next, entry?.task.id))" />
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
