<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { LENGTHS, isOver, justEnded, minutesLeft, remaining } from '../../../domain/focus/timer.ts';
import { durationWords } from '../../../domain/tasks/estimates.ts';
import { useDates } from '../../../application/useDates.ts';
import { useFocusTimer } from '../../../application/useFocusTimer.ts';
import { useSound } from '../../../application/useSound.ts';
import BaseButton from '../ui/BaseButton.vue';

const props = withDefaults(defineProps<{
    taskId: string;
    busy?: boolean;
    loading?: boolean;
    estimate?: number | null;
    doneLabel: string;
}>(), { estimate: null });
const emit = defineEmits<{ done: [] }>();

const { t } = useI18n();
const dates = useDates();
const sound = useSound();
const { timer, restore, start, clear } = useFocusTimer();
const titleId = useId();
const minutes = ref(5);
const fresh = ref(false);
const status = ref('');
const line = ref<string | null>(null);
const now = ref(Date.now());
let ticker: number | undefined;

const custom = (length: number) => !LENGTHS.includes(length);
const lengths = computed(() => (props.estimate && custom(props.estimate) ? [...LENGTHS, props.estimate] : LENGTHS));
watch(lengths, (list) => {
    if (!list.includes(minutes.value)) minutes.value = LENGTHS[0];
});
const chipLabel = (length: number) => (custom(length) ? durationWords(length, t) : t('focus.timer.length', { count: length }));
const startLabel = computed(() => (custom(minutes.value) ? t('focus.timer.startFor', { duration: durationWords(minutes.value, t) }) : t('focus.timer.start', { count: minutes.value })));

const mine = computed(() => (timer.value?.taskId === props.taskId ? timer.value : null));
const over = computed(() => mine.value !== null && isOver(mine.value, now.value));
const left = computed(() => (mine.value ? remaining(mine.value, now.value) : 0));
const leftMinutes = computed(() => (mine.value ? minutesLeft(mine.value, now.value) : 0));
const cheer = computed(() => {
    if (!mine.value) return '';
    const { minutes: length } = mine.value;
    return line.value ? t(line.value, { count: length }) : custom(length) ? t('focus.timer.startedFor', { duration: durationWords(length, t) }) : t('focus.timer.started', { count: length });
});
const leftText = computed(() => (mine.value ? t('focus.timer.left', { count: leftMinutes.value, time: dates.time(mine.value.endsAt) }, leftMinutes.value) : ''));

watch(over, (value) => {
    if (value) status.value = t('focus.timer.over');
});
watch(mine, (value) => {
    if (!value) status.value = '';
});

function tick() {
    const before = now.value;
    now.value = Date.now();
    if (mine.value && justEnded(mine.value, before, now.value)) sound.drip();
}

function begin(length: number, key: string | null = null) {
    line.value = key;
    start(props.taskId, length);
    now.value = Date.now();
    fresh.value = true;
    status.value = cheer.value;
}

function stop() {
    clear(props.taskId);
    fresh.value = false;
}

defineExpose({ begin });

onMounted(() => {
    restore();
    now.value = Date.now();
    ticker = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
});

onBeforeUnmount(() => {
    window.clearInterval(ticker);
    document.removeEventListener('visibilitychange', tick);
});
</script>

<template>
    <section class="focus-timer">
        <h2 :id="titleId" class="visually-hidden">{{ t('focus.timer.title') }}</h2>
        <template v-if="!mine">
            <BaseButton class="focus-timer__start" @click="begin(minutes)">{{ startLabel }}</BaseButton>
            <ToggleGroupRoot type="single" :model-value="String(minutes)" :aria-label="t('focus.timer.lengths')" class="focus-timer__lengths" @update:model-value="(value) => value && (minutes = Number(value))">
                <ToggleGroupItem v-for="length in lengths" :key="length" :value="String(length)" class="focus-timer__length">{{ chipLabel(length) }}</ToggleGroupItem>
            </ToggleGroupRoot>
        </template>
        <template v-else-if="!over">
            <div :class="['focus-timer__bar', { 'focus-timer__bar--fresh': fresh }]" role="progressbar" :aria-labelledby="titleId" aria-valuemin="0" :aria-valuemax="mine.minutes * 60" :aria-valuenow="Math.round(left / 1000)" :aria-valuetext="leftText">
                <span class="focus-timer__fill" :style="{ transform: `scaleX(${left / (mine.minutes * 60_000)})` }" />
            </div>
            <div class="focus-timer__row">
                <p class="focus-timer__left">{{ leftText }}</p>
                <BaseButton variant="ghost" @click="stop">{{ t('focus.timer.stop') }}</BaseButton>
            </div>
            <p v-if="fresh" class="focus-timer__cheer">{{ cheer }}</p>
        </template>
        <div v-else class="focus-timer__over">
            <p class="focus-timer__left">{{ t('focus.timer.over') }}</p>
            <div class="focus-timer__buttons">
                <BaseButton variant="secondary" @click="begin(mine.minutes)">{{ t('focus.timer.keepGoing') }}</BaseButton>
                <BaseButton :loading="loading" :disabled="busy" @click="emit('done')">{{ doneLabel }}</BaseButton>
                <BaseButton variant="secondary" @click="stop">{{ t('focus.timer.stopHere') }}</BaseButton>
            </div>
        </div>
        <p class="visually-hidden" role="status">{{ status }}</p>
    </section>
</template>

<style scoped>
.focus-timer { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-3); }
.focus-timer :deep(.button) { min-height: 2.75rem; }
.focus-timer__start { align-self: stretch; }
.focus-timer :deep(.focus-timer__start) { min-height: 3rem; }
.focus-timer__lengths { align-self: stretch; display: flex; border: var(--border-width) solid var(--color-border-strong); border-radius: var(--radius); overflow: hidden; background: var(--color-surface); }
.focus-timer__length { flex: 1 1 0; min-width: 0; min-height: 2.75rem; padding: 0 var(--space-1); border: none; border-inline-start: var(--border-width) solid var(--color-border-strong); background: none; color: var(--color-ink); font: inherit; font-size: var(--font-size-md); white-space: nowrap; cursor: pointer; }
.focus-timer__length:first-child { border-inline-start: none; border-start-start-radius: calc(var(--radius) - var(--border-width)); border-end-start-radius: calc(var(--radius) - var(--border-width)); }
.focus-timer__length:last-child { border-start-end-radius: calc(var(--radius) - var(--border-width)); border-end-end-radius: calc(var(--radius) - var(--border-width)); }
.focus-timer__length[data-state="on"] { background: var(--color-accent-soft); box-shadow: inset 0 0 0 var(--border-width) var(--color-accent); font-weight: 600; }
.focus-timer__length:focus-visible { outline: 0.125rem solid var(--color-accent); outline-offset: -0.25rem; }
.focus-timer__bar { align-self: stretch; height: 0.75rem; overflow: hidden; border-radius: var(--radius-pill); background: var(--color-accent-soft); }
.focus-timer__fill { display: block; height: 100%; background: var(--color-accent); transform-origin: left; transition: transform 1s linear; }
.focus-timer__bar--fresh .focus-timer__fill { animation: focus-grow 400ms ease-out; }
.focus-timer__row { align-self: stretch; display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
.focus-timer__row :deep(.button) { flex-shrink: 0; }
.focus-timer__left { margin: 0; overflow-wrap: anywhere; }
.focus-timer__cheer { margin: 0; color: var(--color-muted); animation: fade-in 200ms; }
.focus-timer__over { display: flex; flex-direction: column; gap: var(--space-3); }
.focus-timer__buttons { display: flex; flex-wrap: wrap; gap: var(--space-3); }

@keyframes focus-grow { from { transform: scaleX(0); } }
</style>
