<script setup lang="ts">
import type { Task } from '../../../domain/tasks/task.ts';
import { computed, nextTick, ref, watch, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { Sunrise } from '../../icons.ts';
import BaseButton from '../ui/BaseButton.vue';
import { useDates } from '../../../application/useDates.ts';
import { useFocusTimer } from '../../../application/useFocusTimer.ts';
import { useTaskCompletion } from '../../../application/useTaskCompletion.ts';
import { useTaskPlanning } from '../../../application/useTaskPlanning.ts';
import { minutesLeft, remaining, type Timer } from '../../../domain/focus/timer.ts';
import { doneAround, durationWords } from '../../../domain/tasks/estimates.ts';
import { reasonWords, type NextReason } from '../../../domain/tasks/nextUp.ts';
import InFocusTaskMenu from './InFocusTaskMenu.vue';
import TaskContext from './TaskContext.vue';

const props = withDefaults(defineProps<{
    entry: { task: Task; reason?: NextReason; dueOn?: string | null };
    today: string;
    swappable?: boolean;
    listed: readonly Task[];
    timer?: Timer | null;
    now: number;
}>(), { timer: null });
const emit = defineEmits<{ swap: [] }>();

const { t } = useI18n();
const router = useRouter();
const dates = useDates();
const completion = useTaskCompletion();
const planning = useTaskPlanning();
const focusTimer = useFocusTimer();
type ButtonRef = Ref<InstanceType<typeof BaseButton> | null>;

const busy = ref<'done' | 'tomorrow' | null>(null);
const doneButton: ButtonRef = ref(null);
const tomorrowButton: ButtonRef = ref(null);
const startButton: ButtonRef = ref(null);
const actionsRow = ref<HTMLElement | null>(null);
defineExpose({ start: startButton });
const announcement = ref('');

const task = computed(() => props.entry.task);
const reason = computed(() => {
    const { task: shownTask, reason: why, dueOn = null } = props.entry;
    return props.timer || !why ? '' : reasonWords({ task: shownTask, reason: why, dueOn }, props.today, t, dates);
});
const ends = computed(() => {
    const minutes = task.value.estimateMinutes;
    if (props.timer || !minutes) return null;
    const time = dates.time(doneAround(props.now, minutes));
    return props.entry.reason === 'small' ? t('today.next.doneAroundOnly', { time }) : t('today.next.doneAround', { duration: durationWords(minutes, t), time });
});
const leftCount = computed(() => (props.timer ? minutesLeft(props.timer, props.now) : 0));
const leftText = computed(() => props.timer && t('focus.timer.left', { count: leftCount.value, time: dates.time(props.timer.endsAt) }, leftCount.value));
const fill = computed(() => (props.timer ? remaining(props.timer, props.now) / (props.timer.minutes * 60_000) : 0));
const head = computed(() => props.listed.find((each) => each.id === task.value.parentId) ?? task.value);

watch(() => task.value.id, (id, before) => {
    if (before) announcement.value = t('today.next.announce', { title: task.value.title });
});

watch(() => props.timer === null, async () => {
    const hadFocus = actionsRow.value?.contains(document.activeElement);
    await nextTick();
    if (hadFocus) startButton.value?.$el.focus({ preventScroll: true });
});

async function run(kind: 'done' | 'tomorrow', button: ButtonRef, action: () => Promise<unknown>) {
    const el: HTMLElement | undefined = button.value?.$el;
    const hadFocus = document.activeElement === el;
    busy.value = kind;
    await action();
    busy.value = null;
    await nextTick();
    if (hadFocus && el?.isConnected) el.focus({ preventScroll: true });
}

const done = () => run('done', doneButton, () => completion.complete(task.value));
const tomorrow = () => run('tomorrow', tomorrowButton, () => planning.postpone(head.value, props.listed));
</script>

<template>
    <section class="next-up" aria-labelledby="next-up-title">
        <h2 id="next-up-title" class="visually-hidden">{{ t('today.next.title') }}</h2>
        <Transition name="next-up" mode="out-in">
            <div :key="task.id" class="next-up__text">
                <TaskContext class="next-up__context" :task="task" />
                <div class="next-up__heading">
                    <p class="next-up__title" :title="task.title">{{ task.title }}</p>
                    <InFocusTaskMenu :task="task" :disabled="busy !== null" :removed="focusTimer.clear" />
                </div>
                <template v-if="timer">
                    <div class="next-up__bar" aria-hidden="true"><span class="next-up__fill" :style="{ transform: `scaleX(${fill})` }" /></div>
                    <p class="next-up__reason next-up__time">{{ leftText }}</p>
                </template>
                <template v-else>
                    <p class="next-up__reason">{{ reason }}</p>
                    <p v-if="ends" class="next-up__reason next-up__time">{{ ends }}</p>
                </template>
            </div>
        </Transition>
        <div ref="actionsRow" class="next-up__actions">
            <BaseButton v-if="timer" ref="startButton" class="next-up__start" @click="router.push({ name: 'focus', params: { id: timer.taskId } })">{{ t('today.next.backToIt') }}</BaseButton>
            <template v-else>
                <BaseButton ref="startButton" class="next-up__start" :disabled="busy !== null" @click="router.push({ name: 'focus', params: { id: task.id } })">{{ t('today.next.start') }}</BaseButton>
                <BaseButton ref="doneButton" variant="secondary" :loading="busy === 'done'" :disabled="busy !== null" @click="done">{{ t(task.parentId ? 'focus.stepDone' : 'today.next.done') }}</BaseButton>
                <BaseButton ref="tomorrowButton" variant="ghost" :loading="busy === 'tomorrow'" :disabled="busy !== null" :aria-label="t('today.budget.moveLabel', { title: head.title })" @click="tomorrow"><Sunrise size="1.125rem" aria-hidden="true" />{{ t('tasks.plan.tomorrow') }}</BaseButton>
                <BaseButton v-if="swappable" variant="ghost" :disabled="busy !== null" :aria-label="t('today.next.swapLabel')" @click="emit('swap')">{{ t('today.next.swap') }}</BaseButton>
            </template>
        </div>
        <p class="visually-hidden" aria-live="polite">{{ announcement }}</p>
    </section>
</template>

<style scoped>
.next-up { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-5); border: var(--border-width) solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); }
.next-up__text { display: flex; flex-direction: column; gap: var(--space-2); }
.next-up__heading { display: flex; align-items: flex-start; gap: var(--space-2); }
.next-up__heading :deep(.task-menu__trigger) { flex: none; }
.next-up__title { flex: 1; min-width: 0; margin: 0; font-family: var(--font-display); font-weight: var(--font-display-weight); font-size: 1.75rem; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.next-up__reason { margin: 0; color: var(--color-muted); }
.next-up__time { font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.next-up__bar { height: 0.75rem; overflow: hidden; border-radius: var(--radius-pill); background: var(--color-accent-soft); }
.next-up__fill { display: block; height: 100%; background: var(--color-accent); transform-origin: left; transition: transform 1s linear; }
.next-up__actions { display: flex; flex-wrap: wrap; gap: var(--space-3); }
.next-up__actions :deep(.button) { min-height: 3rem; }
.next-up__start { flex: 1 1 auto; }
.next-up-enter-active, .next-up-leave-active { transition: opacity 150ms ease-out; }
.next-up-enter-from, .next-up-leave-to { opacity: 0; }
@media (max-width: 30rem) {
    .next-up__start { flex-basis: 100%; }
    .next-up__actions > :not(.next-up__start) { flex: 1 1 auto; }
}
</style>
