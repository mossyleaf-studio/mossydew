<script setup>
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { ChevronDown, ChevronRight } from '../icons.js';
import FocusTimer from '../components/focus/FocusTimer.vue';
import StuckSheet from '../components/focus/StuckSheet.vue';
import DurationChips from '../components/tasks/DurationChips.vue';
import DropCheck from '../components/tasks/DropCheck.vue';
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import { useApi } from '../composables/useApi.js';
import { useDates } from '../composables/useDates.js';
import { useFocusTimer } from '../composables/useFocusTimer.js';
import { useProjects } from '../composables/useProjects.js';
import { useStepSheet } from '../composables/useStepSheet.js';
import { useTaskActions } from '../composables/useTaskActions.js';
import { useToast } from '../composables/useToast.js';
import { dueWords } from '../focus/due.js';
import { isOver } from '../focus/timer.js';
import { canMakeSmaller, nextStep } from '../tasks/subtasks.js';

const props = defineProps({
    id: { type: String, required: true },
});

const { t } = useI18n();
const router = useRouter();
const api = useApi();
const dates = useDates();
const toast = useToast();
const actions = useTaskActions();
const focusTimer = useFocusTimer();
const stepSheet = useStepSheet();
const projects = useProjects();
const task = ref(null);
const subtasks = ref(null);
const failure = ref(null);
const busy = ref(null);
const asking = ref(false);
const yes = ref(null);
const heading = ref(null);
const announcement = ref('');
const stuckOpen = ref(false);
const stuckButton = ref(null);
const timerPanel = ref(null);
const picked = ref(undefined);
let estimating = false;

function fetchTask() {
    failure.value = null;
    Promise.all([api.load(`/api/tasks/${props.id}`, task), api.load(`/api/tasks/${props.id}/subtasks`, subtasks)])
        .catch((error) => { failure.value = error.status === 404 ? 'missing' : 'error'; });
}

watch(() => props.id, () => {
    task.value = null;
    subtasks.value = null;
    fetchTask();
}, { immediate: true });

const step = computed(() => nextStep(subtasks.value ?? []));
const current = computed(() => step.value ?? task.value);
const progress = computed(() => ({ done: (subtasks.value ?? []).filter((subtask) => subtask.done).length, total: (subtasks.value ?? []).length }));
const lastOpenStep = computed(() => step.value !== null && progress.value.total - progress.value.done === 1);
const project = computed(() => projects.byId.value.get(task.value?.projectId));
const due = computed(() => dueWords(task.value?.dueOn, dates.today.value));
const dueText = computed(() => t(`focus.due.${due.value.key}`, { count: due.value.count, day: due.value.format && dates[due.value.format](task.value.dueOn) }));

watch(heading, (element) => element?.focus({ preventScroll: true }));
watch(yes, (button) => button?.$el.focus());
watch(() => step.value?.id, (id, previous) => {
    if (id && previous) announcement.value = t('focus.next.announce', { title: step.value.title });
});
watch(() => task.value?.done, (done) => {
    if (done && busy.value === null) focusTimer.clear(props.id);
});

const timerEnded = () => focusTimer.timer.value?.taskId === props.id && isOver(focusTimer.timer.value, Date.now());
const shownEstimate = computed(() => (picked.value === undefined ? task.value.estimateMinutes ?? null : picked.value));

async function complete(source) {
    if (source !== 'last' && lastOpenStep.value) {
        if (timerEnded()) focusTimer.clear(props.id);
        asking.value = true;
        busy.value = 'asking';
        return;
    }
    busy.value = source;
    const completion = await actions.complete(current.value);
    if (completion && (task.value.done || timerEnded())) focusTimer.clear(props.id);
    busy.value = null;
    asking.value = false;
}

function notYet() {
    heading.value?.focus({ preventScroll: true });
    const pending = step.value;
    asking.value = false;
    busy.value = null;
    stepSheet.open(task.value, { prompt: 'next', onFirstAdd: () => actions.complete(pending) });
}

async function estimate(minutes) {
    picked.value = minutes;
    if (estimating) return;
    estimating = true;
    let sent;
    do {
        sent = picked.value;
        if ((await actions.estimate(task.value, sent)) === null && sent === picked.value) break;
    } while (sent !== picked.value);
    estimating = false;
    picked.value = undefined;
}

function leave() {
    if (window.history.state?.back) router.back();
    else router.push('/');
}

async function later(when) {
    busy.value = 'later';
    const planned = await actions.plan(task.value, when);
    busy.value = null;
    if (planned === null) return;
    focusTimer.clear(props.id);
    toast.success(t(`focus.planned.${when}`));
    leave();
}

function smaller() {
    stuckButton.value.$el.focus();
    stepSheet.open(task.value);
}

function fiveMinutes() {
    timerPanel.value.begin(5, 'focus.stuck.cheer');
}

function stopForNow() {
    focusTimer.clear(props.id);
    leave();
}

function moved(when) {
    focusTimer.clear(props.id);
    toast.success(t(`focus.stuck.moved.${when}`));
    router.push('/');
}
</script>

<template>
    <div class="page focus">
        <EmptyState v-if="failure" :title="t(`focus.${failure}.title`)" :hint="t(`focus.${failure}.hint`)">
            <BaseButton v-if="failure === 'error'" variant="secondary" @click="fetchTask">{{ t('focus.retry') }}</BaseButton>
            <BaseButton @click="router.push('/')">{{ t('focus.backToToday') }}</BaseButton>
        </EmptyState>
        <EmptyState v-else-if="task?.done" :title="t('focus.finished.title', { title: task.title })">
            <BaseButton @click="router.push('/')">{{ t('focus.backToToday') }}</BaseButton>
        </EmptyState>
        <template v-else-if="task && subtasks">
            <p v-if="task.parentId" class="focus__context">{{ t('focus.stepOf', { title: task.parentTitle }) }}</p>
            <p v-else class="focus__context">
                <span class="focus__dot" :style="{ '--tone': project ? `var(--project-${project.color})` : 'var(--color-subtle)' }" aria-hidden="true" />
                {{ project?.name ?? t('nav.inbox') }}
            </p>
            <h1 ref="heading" tabindex="-1" class="focus__title">{{ task.title }}</h1>
            <p v-if="due" class="focus__due">{{ dueText }}</p>
            <CollapsibleRoot v-if="task.notes" class="focus__notes">
                <CollapsibleTrigger class="focus__notes-toggle"><ChevronRight size="1rem" aria-hidden="true" />{{ t('focus.notes') }}</CollapsibleTrigger>
                <CollapsibleContent><p class="focus__notes-text">{{ task.notes }}</p></CollapsibleContent>
            </CollapsibleRoot>
            <div class="focus__estimate">
                <p class="focus__estimate-label">{{ t('focus.estimate') }}</p>
                <DurationChips :model-value="shownEstimate" :label="t('focus.estimate')" @update:model-value="estimate" />
            </div>
            <section v-if="step" class="focus__step">
                <h2 class="focus__step-heading">{{ t('focus.next.title') }}</h2>
                <div class="focus__step-row">
                    <DropCheck :done="false" :disabled="busy !== null" :label="t('tasks.complete', { title: step.title })" @toggle="complete('check')" />
                    <Transition name="focus-step" mode="out-in">
                        <span :key="step.id" class="focus__step-title">{{ step.title }}</span>
                    </Transition>
                </div>
                <div v-if="asking" class="focus__last">
                    <p class="focus__last-question" role="status">{{ t('focus.last.question', { title: task.title }) }}</p>
                    <div class="focus__last-actions">
                        <BaseButton variant="secondary" :disabled="busy === 'last'" @click="notYet">{{ t('focus.last.notYet') }}</BaseButton>
                        <BaseButton ref="yes" :loading="busy === 'last'" @click="complete('last')">{{ t('focus.last.yes') }}</BaseButton>
                    </div>
                </div>
                <p v-else class="focus__progress">{{ t('focus.next.progress', progress) }}</p>
                <p class="visually-hidden" aria-live="polite">{{ announcement }}</p>
            </section>
            <div class="focus__helpers">
                <BaseButton v-if="canMakeSmaller(task)" variant="secondary" @click="stepSheet.open(task)">{{ t('focus.steps.title') }}</BaseButton>
                <BaseButton ref="stuckButton" variant="secondary" :disabled="busy !== null" @click="stuckOpen = true">{{ t('focus.stuck.open') }}</BaseButton>
            </div>
            <FocusTimer ref="timerPanel" :task-id="id" :estimate="shownEstimate" :busy="busy !== null" :loading="busy === 'timer'" @done="complete('timer')" />
            <StuckSheet v-model:open="stuckOpen" :task="task" :step="step" @steps="smaller" @five="fiveMinutes" @stop="stopForNow" @moved="moved" />
            <div class="focus__actions">
                <BaseButton variant="ghost" @click="leave">{{ t('focus.leave') }}</BaseButton>
                <DropdownMenuRoot :modal="false">
                    <DropdownMenuTrigger as-child>
                        <BaseButton variant="secondary" :loading="busy === 'later'" :disabled="busy !== null">{{ t('focus.notNow') }}<ChevronDown size="1rem" aria-hidden="true" /></BaseButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuPortal>
                        <DropdownMenuContent class="popover focus__menu" :side-offset="4" align="center">
                            <DropdownMenuItem class="popover__item" @select="later('tomorrow')">{{ t('tasks.plan.tomorrow') }}</DropdownMenuItem>
                            <DropdownMenuItem class="popover__item" @select="later('next_week')">{{ t('tasks.plan.next_week') }}</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenuPortal>
                </DropdownMenuRoot>
                <BaseButton class="focus__done" :loading="busy === 'bar'" :disabled="busy !== null" @click="complete('bar')">{{ t(step ? 'focus.stepDone' : 'focus.done') }}</BaseButton>
            </div>
        </template>
    </div>
</template>

<style scoped>
.focus.page { flex: 1; width: 100%; max-width: 36rem; gap: var(--space-4); }
.focus :deep(.button) { min-height: 2.75rem; }
.focus__context { display: flex; align-items: center; gap: var(--space-2); margin: 0; color: var(--color-muted); overflow-wrap: anywhere; }
.focus__dot { flex-shrink: 0; width: 0.625rem; height: 0.625rem; border-radius: 50%; background: var(--tone); }
.focus__title { margin: 0; font-family: var(--font-display); font-weight: var(--font-display-weight); font-size: 2rem; overflow-wrap: anywhere; }
.focus__title:focus { outline: none; }
.focus__due { margin: 0; color: var(--color-muted); }
.focus__notes-toggle { display: inline-flex; align-items: center; gap: var(--space-1); min-height: 2.75rem; padding: 0; border: none; background: none; color: var(--color-muted); cursor: pointer; }
.focus__notes-toggle[data-state="open"] svg { transform: rotate(90deg); }
.focus__notes-text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.focus__estimate { display: flex; flex-direction: column; gap: var(--space-2); }
.focus__estimate-label { margin: 0; color: var(--color-muted); }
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
.focus__actions { display: flex; gap: var(--space-3); margin-top: auto; padding-top: var(--space-5); }
.focus__actions :deep(.button) { min-height: 3rem; }
.focus__done { flex: 1; }
@media (max-width: 30rem) {
    .focus__helpers { flex-direction: column; }
}
</style>

<style>
.focus__menu .popover__item { min-height: 2.75rem; }
</style>
