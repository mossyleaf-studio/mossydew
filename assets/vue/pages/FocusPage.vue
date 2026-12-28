<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { ChevronRight } from '../icons.ts';
import FocusTimer from '../components/focus/FocusTimer.vue';
import LaterMenu from '../components/focus/LaterMenu.vue';
import StuckSheet from '../components/focus/StuckSheet.vue';
import TaskContext from '../components/tasks/TaskContext.vue';
import DurationChips from '../components/tasks/DurationChips.vue';
import DropCheck from '../components/tasks/DropCheck.vue';
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import PageFailure from '../components/ui/PageFailure.vue';
import { ApiError, useApi } from '../composables/useApi.ts';
import { useDates } from '../composables/useDates.ts';
import { useFocusTimer } from '../composables/useFocusTimer.ts';
import { focusPlaced } from '../composables/useKeptFocus.ts';
import { useStepSheet } from '../composables/useStepSheet.ts';
import { useTaskActions } from '../composables/useTaskActions.ts';
import { useToast } from '../composables/useToast.ts';
import { afterDone } from '../focus/afterDone.ts';
import { dueText } from '../focus/due.ts';
import { isOver } from '../focus/timer.ts';
import { durationWords } from '../tasks/estimates.ts';
import { reasonWords, type NextReason } from '../tasks/nextUp.ts';
import { canMakeSmaller, nextStep } from '../tasks/subtasks.ts';
import { progressChoice } from '../i18n/progressChoice.ts';
import type { Task } from '../tasks/task.ts';
import type { TodayView } from '../tasks/views.ts';

const props = defineProps<{
    id: string;
}>();

const { t } = useI18n();
const router = useRouter();
const api = useApi();
const dates = useDates();
const toast = useToast();
const actions = useTaskActions();
const focusTimer = useFocusTimer();
const stepSheet = useStepSheet();
type After = { task: Task; reason: null; today?: string } | { task: Task; reason: NextReason; dueOn: string | null; today: string };

const task = ref<Task | null>(null);
const subtasks = ref<Task[] | null>(null);
const siblings = ref<Task[] | null>(null);
const after = ref<After | null | undefined>(undefined);
const doneState = ref<InstanceType<typeof EmptyState> | null>(null);
const estimateBox = ref<HTMLElement | null>(null);
const estimateOpen = ref(false);
const failure = ref<'missing' | 'error' | null>(null);
const busy = ref<string | null>(null);
const asking = ref(false);
const yes = ref<InstanceType<typeof BaseButton> | null>(null);
const heading = ref<HTMLElement | null>(null);
const announcement = ref('');
const stuckOpen = ref(false);
const stuckButton = ref<InstanceType<typeof BaseButton> | null>(null);
const timerPanel = ref<InstanceType<typeof FocusTimer> | null>(null);
const picked = reactive(new Map<string, number | null>());
let lookup = 0;

function fetchTask() {
    failure.value = null;
    Promise.all([
        api.load(`/api/tasks/${props.id}`, task).then<unknown>((loaded) => loaded?.parentId && api.load(`/api/tasks/${loaded.parentId}/subtasks`, siblings)),
        api.load(`/api/tasks/${props.id}/subtasks`, subtasks),
    ])
        .catch((error) => { failure.value = error instanceof ApiError && error.status === 404 ? 'missing' : 'error'; });
}

watch(() => props.id, () => {
    task.value = null;
    subtasks.value = null;
    siblings.value = null;
    estimateOpen.value = false;
    announcement.value = '';
    fetchTask();
}, { immediate: true });

const step = computed(() => nextStep(subtasks.value ?? []));
const current = computed(() => step.value ?? task.value);
const progress = computed(() => ({ done: (subtasks.value ?? []).filter((subtask) => subtask.done).length, total: (subtasks.value ?? []).length }));
const parent = computed(() => (task.value?.parentId ? { id: task.value.parentId, title: task.value.parentTitle } : task.value));
const parentSteps = computed(() => (task.value?.parentId ? siblings.value : subtasks.value) ?? []);
const lastOpenStep = computed(() => parent.value !== null && parentSteps.value.filter((subtask) => !subtask.done).length === 1);
const doneLabel = computed(() => t(step.value || task.value?.parentId ? 'focus.stepDone' : 'focus.done'));
const dueLine = computed(() => task.value?.dueOn && dueText(task.value.dueOn, dates.today.value, t, dates));

watch(heading, (element) => element?.focus({ preventScroll: true }));
watch(yes, (button) => button?.$el.focus());
watch(() => step.value?.id, (id, previous) => {
    if (id && previous && step.value) announcement.value = t('focus.next.announce', { title: step.value.title });
});
watch(() => Boolean(task.value?.done) && busy.value === null, (settled) => {
    lookup += 1;
    after.value = undefined;
    if (!settled) return;
    focusTimer.clear(props.id);
    lookUp();
}, { immediate: true });

const timerEnded = (id = props.id) => focusTimer.timer.value?.taskId === id && isOver(focusTimer.timer.value, Date.now());
const shownEstimate = computed(() => (picked.has(task.value?.id ?? '') ? picked.get(task.value?.id ?? '') ?? null : task.value?.estimateMinutes ?? null));
const estimateCollapsed = computed(() => !estimateOpen.value && shownEstimate.value !== null);

async function lookUp() {
    const mine = lookup;
    const item = task.value;
    if (!item) return;
    let found: After | null;
    try {
        const steps = item.parentId ? await api.get<Task[]>(`/api/tasks/${item.parentId}/subtasks`) : [];
        found = afterDone(item, steps, []);
        if (!found) {
            const view = await api.get<TodayView>('/api/tasks/today');
            const entry = afterDone(item, steps, view.next);
            found = entry && { ...entry, today: view.date };
        }
    } catch {
        found = null;
    }
    if (mine !== lookup) return;
    after.value = found;
    announcement.value = [t('focus.finished.title', { title: item.title }), found && t(found.reason ? 'today.next.announce' : 'focus.next.announce', { title: found.task.title })].filter(Boolean).join('. ');
    await nextTick();
    if (!focusPlaced()) doneState.value?.$el.querySelector('button')?.focus({ preventScroll: true });
}

async function complete(source: string) {
    if (source !== 'last' && lastOpenStep.value) {
        if (timerEnded()) focusTimer.clear(props.id);
        asking.value = true;
        busy.value = 'asking';
        return;
    }
    const id = props.id;
    const whole = task.value;
    const next = current.value;
    if (!whole || !next) return;
    busy.value = source;
    const kept = focusTimer.timer.value?.taskId === id ? focusTimer.timer.value : null;
    const completion = await actions.complete(next, { onUndo: () => focusTimer.resume(kept) });
    if (completion && (whole.done || timerEnded(id))) focusTimer.clear(id);
    busy.value = null;
    asking.value = false;
}

function notYet() {
    heading.value?.focus({ preventScroll: true });
    const pending = current.value;
    asking.value = false;
    busy.value = null;
    if (parent.value) stepSheet.open(parent.value, { prompt: 'next', onFirstAdd: () => pending && actions.complete(pending) });
}

async function changeEstimate() {
    estimateOpen.value = true;
    await nextTick();
    estimateBox.value?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
}

async function estimate(minutes: number | null) {
    const item = task.value;
    if (!item) return;
    estimateOpen.value = true;
    const saving = picked.has(item.id);
    picked.set(item.id, minutes);
    if (saving) return;
    let sent: number | null;
    do {
        sent = picked.get(item.id) ?? null;
        await actions.estimate(item, sent);
    } while (picked.get(item.id) !== sent);
    picked.delete(item.id);
}

function leave() {
    const state: unknown = window.history.state;
    if (typeof state === 'object' && state && 'back' in state && state.back) router.back();
    else router.push('/');
}

async function later(when: string) {
    if (!task.value) return;
    busy.value = 'later';
    const planned = await actions.plan(task.value, when);
    busy.value = null;
    if (planned === null) return;
    focusTimer.clear(props.id);
    toast.success(t(`focus.planned.${when}`));
    leave();
}

function smaller() {
    stuckButton.value?.$el.focus();
    if (task.value) stepSheet.open(task.value);
}

function fiveMinutes() {
    timerPanel.value?.begin(5, 'focus.stuck.cheer');
}

function stopForNow() {
    focusTimer.clear(props.id);
    leave();
}

function moved(when: string) {
    focusTimer.clear(props.id);
    toast.success(t(`focus.stuck.moved.${when}`));
    router.push('/');
}
</script>

<template>
    <div class="page focus">
        <p class="visually-hidden" aria-live="polite">{{ announcement }}</p>
        <PageFailure v-if="!failure" />
        <EmptyState v-if="failure" :title="t(`focus.${failure}.title`)" :hint="t(`focus.${failure}.hint`)">
            <BaseButton v-if="failure === 'error'" variant="secondary" @click="fetchTask">{{ t('focus.retry') }}</BaseButton>
            <BaseButton @click="router.push('/')">{{ t('focus.backToToday') }}</BaseButton>
        </EmptyState>
        <EmptyState v-else-if="task?.done" ref="doneState" :title="t('focus.finished.title', { title: task.title })">
            <template v-if="after !== undefined">
                <div v-if="after" class="focus__after">
                    <p class="focus__after-label">{{ t(after.reason ? 'today.next.title' : 'focus.next.title') }}</p>
                    <TaskContext v-if="after.reason" :task="after.task" />
                    <p class="focus__after-title">{{ after.task.title }}</p>
                    <p v-if="after.reason" class="focus__after-reason">{{ reasonWords(after, after.today, t, dates) }}</p>
                    <BaseButton @click="router.replace({ name: 'focus', params: { id: after.task.id } })">{{ t('today.next.start') }}</BaseButton>
                    <BaseButton variant="secondary" @click="router.push('/')">{{ t('focus.backToToday') }}</BaseButton>
                </div>
                <BaseButton v-else @click="router.push('/')">{{ t('focus.backToToday') }}</BaseButton>
            </template>
        </EmptyState>
        <template v-else-if="task && subtasks && (!task.parentId || siblings)">
            <TaskContext class="focus__context" :task="task" />
            <h1 ref="heading" tabindex="-1" class="focus__title">{{ task.title }}</h1>
            <p v-if="dueLine" class="focus__due">{{ dueLine }}</p>
            <section v-if="step || asking" class="focus__step">
                <template v-if="step">
                    <h2 class="focus__step-heading">{{ t('focus.next.title') }}</h2>
                    <div class="focus__step-row">
                        <DropCheck :done="false" :disabled="busy !== null" :label="t('tasks.complete', { title: step.title })" @toggle="complete('check')" />
                        <Transition name="focus-step" mode="out-in">
                            <span :key="step.id" class="focus__step-title">{{ step.title }}</span>
                        </Transition>
                    </div>
                </template>
                <div v-if="asking" class="focus__last">
                    <p class="focus__last-question" role="status">{{ t('focus.last.question', { title: parent?.title }) }}</p>
                    <div class="focus__last-actions">
                        <BaseButton variant="secondary" :disabled="busy === 'last'" @click="notYet">{{ t('focus.last.notYet') }}</BaseButton>
                        <BaseButton ref="yes" :loading="busy === 'last'" @click="complete('last')">{{ t('focus.last.yes') }}</BaseButton>
                    </div>
                </div>
                <p v-else class="focus__progress">{{ t('focus.next.progress', progress, progressChoice(progress.done, progress.total)) }}</p>
            </section>
            <FocusTimer ref="timerPanel" :task-id="id" :estimate="shownEstimate" :busy="busy !== null" :loading="busy === 'timer'" :done-label="doneLabel" @done="complete('timer')" />
            <CollapsibleRoot v-if="task.notes" class="focus__notes">
                <CollapsibleTrigger class="focus__notes-toggle"><ChevronRight size="1rem" aria-hidden="true" />{{ t('focus.notes') }}</CollapsibleTrigger>
                <CollapsibleContent><p class="focus__notes-text">{{ task.notes }}</p></CollapsibleContent>
            </CollapsibleRoot>
            <div class="focus__helpers">
                <BaseButton ref="stuckButton" variant="secondary" :disabled="busy !== null" @click="stuckOpen = true">{{ t('focus.stuck.open') }}</BaseButton>
                <BaseButton v-if="canMakeSmaller(task)" variant="secondary" @click="stepSheet.open(task)">{{ t('focus.steps.title') }}</BaseButton>
            </div>
            <div ref="estimateBox" class="focus__estimate">
                <div v-if="estimateCollapsed && shownEstimate !== null" class="focus__estimate-line">
                    <p class="focus__estimate-label">{{ t('tasks.estimate.takes', { duration: durationWords(shownEstimate, t) }) }}</p>
                    <BaseButton variant="ghost" :aria-label="t('focus.estimateChangeLabel')" @click="changeEstimate">{{ t('focus.estimateChange') }}</BaseButton>
                </div>
                <template v-else>
                    <p class="focus__estimate-label">{{ t('focus.estimate') }}</p>
                    <DurationChips :model-value="shownEstimate" :label="t('focus.estimate')" @update:model-value="estimate" />
                </template>
            </div>
            <StuckSheet v-model:open="stuckOpen" :task="task" :step="step" @steps="smaller" @five="fiveMinutes" @stop="stopForNow" @moved="moved" />
            <div class="focus__actions">
                <BaseButton variant="ghost" @click="leave">{{ t('focus.leave') }}</BaseButton>
                <LaterMenu :disabled="busy !== null" :loading="busy === 'later'" @later="later" />
                <BaseButton class="focus__done" :loading="busy === 'bar'" :disabled="busy !== null" @click="complete('bar')">{{ doneLabel }}</BaseButton>
            </div>
        </template>
    </div>
</template>

<style scoped>
.focus.page { flex: 1; width: 100%; max-width: 36rem; gap: var(--space-4); margin-inline: auto; }
.focus :deep(.button) { min-height: 2.75rem; }
.focus__title { margin: 0; font-family: var(--font-display); font-weight: var(--font-display-weight); font-size: 2rem; overflow-wrap: anywhere; }
.focus__title:focus { outline: none; }
.focus__due { margin: 0; color: var(--color-muted); }
.focus__notes-toggle { display: inline-flex; align-items: center; gap: var(--space-1); min-height: 2.75rem; padding: 0; border: none; background: none; color: var(--color-muted); cursor: pointer; }
.focus__notes-toggle[data-state="open"] svg { transform: rotate(90deg); }
.focus__notes-text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.focus__estimate { display: flex; flex-direction: column; gap: var(--space-2); }
.focus__estimate-label { margin: 0; color: var(--color-muted); }
.focus__estimate-line { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
.focus__after { align-self: stretch; display: flex; flex-direction: column; gap: var(--space-2); margin-top: var(--space-4); text-align: start; }
.focus__after :deep(.button) { min-height: 3rem; }
.focus__after-label { margin: 0; color: var(--color-muted); font-size: var(--font-size-md); }
.focus__after-title { margin: 0; font-family: var(--font-display); font-weight: var(--font-display-weight); font-size: 1.75rem; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.focus__after-reason { margin: 0 0 var(--space-2); color: var(--color-muted); }
.focus__step { display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-4); border: var(--border-width) solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); }
.focus__step-heading { margin: 0; color: var(--color-muted); font-size: var(--font-size-md); }
.focus__step-row { display: flex; align-items: center; gap: var(--space-3); }
.focus__step :deep(.drop-check) { width: 2.75rem; height: 2.75rem; }
.focus__step-title { font-size: 1.5rem; overflow-wrap: anywhere; }
.focus__progress { margin: 0; color: var(--color-muted); }
.focus__last { display: flex; flex-direction: column; gap: var(--space-3); }
.focus__last-question { margin: 0; overflow-wrap: anywhere; }
.focus__last-actions { display: flex; flex-wrap: wrap; gap: var(--space-3); }
.focus__last-actions :deep(.button) { flex: 1; }
.focus__helpers { display: flex; gap: var(--space-3); }
.focus__helpers :deep(.button) { flex: 1; }
.focus-step-enter-active, .focus-step-leave-active { transition: opacity 150ms ease-out; }
.focus-step-enter-from, .focus-step-leave-to { opacity: 0; }
.focus__actions { display: flex; flex-wrap: wrap; gap: var(--space-3); margin-top: auto; padding-top: var(--space-5); }
.focus__actions :deep(.button) { position: relative; min-height: 3rem; }
.focus__actions :deep(.spinner) { position: absolute; inset-inline-start: 0.0625rem; }
.focus__done { flex: auto; }
@media (max-width: 30rem) {
    .focus__helpers { flex-direction: column; }
}
</style>
