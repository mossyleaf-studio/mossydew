<script setup>
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { LENGTHS, isOver, justEnded, remaining } from '../../focus/timer.js';
import { durationWords } from '../../tasks/estimates.js';
import { useDates } from '../../composables/useDates.js';
import { useFocusTimer } from '../../composables/useFocusTimer.js';
import { useSound } from '../../composables/useSound.js';
import BaseButton from '../ui/BaseButton.vue';

const props = defineProps({
    taskId: { type: String, required: true },
    busy: { type: Boolean, default: false },
    loading: { type: Boolean, default: false },
    estimate: { type: Number, default: null },
});
const emit = defineEmits(['done']);

const { t } = useI18n();
const dates = useDates();
const sound = useSound();
const { timer, restore, start, clear } = useFocusTimer();
const titleId = useId();
const minutes = ref(5);
const fresh = ref(false);
const line = ref(null);
const now = ref(Date.now());
let ticker = null;

const custom = (length) => !LENGTHS.includes(length);
const lengths = computed(() => (props.estimate && custom(props.estimate) ? [...LENGTHS, props.estimate] : LENGTHS));
watch(lengths, (list) => {
    if (!list.includes(minutes.value)) minutes.value = LENGTHS[0];
});
const chipLabel = (length) => (custom(length) ? durationWords(length, t) : t('focus.timer.length', { count: length }));
const startLabel = computed(() => (custom(minutes.value) ? t('focus.timer.startFor', { duration: durationWords(minutes.value, t) }) : t('focus.timer.start', { count: minutes.value })));

const mine = computed(() => (timer.value?.taskId === props.taskId ? timer.value : null));
const over = computed(() => mine.value !== null && isOver(mine.value, now.value));
const left = computed(() => (mine.value ? remaining(mine.value, now.value) : 0));
const leftMinutes = computed(() => (left.value < 60_000 ? 0 : Math.ceil(left.value / 60_000)));
const cheer = computed(() => (line.value ? t(line.value, { count: mine.value.minutes }) : custom(mine.value.minutes) ? t('focus.timer.startedFor', { duration: durationWords(mine.value.minutes, t) }) : t('focus.timer.started', { count: mine.value.minutes })));
const leftText = computed(() => t('focus.timer.left', { count: leftMinutes.value, time: dates.time(mine.value.endsAt) }, leftMinutes.value));

function tick() {
    const before = now.value;
    now.value = Date.now();
    if (mine.value && justEnded(mine.value, before, now.value)) sound.drip();
}

function begin(length, key = null) {
    line.value = key;
    start(props.taskId, length);
    now.value = Date.now();
    fresh.value = true;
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
        <h2 :id="titleId" class="focus-timer__title">{{ t('focus.timer.title') }}</h2>
        <template v-if="!mine">
            <ToggleGroupRoot type="single" :model-value="String(minutes)" :aria-label="t('focus.timer.lengths')" class="focus-timer__lengths" @update:model-value="(value) => value && (minutes = Number(value))">
                <ToggleGroupItem v-for="length in lengths" :key="length" :value="String(length)" class="focus-timer__length">{{ chipLabel(length) }}</ToggleGroupItem>
            </ToggleGroupRoot>
            <BaseButton variant="secondary" @click="begin(minutes)">{{ startLabel }}</BaseButton>
        </template>
        <template v-else-if="!over">
            <div :class="['focus-timer__bar', { 'focus-timer__bar--fresh': fresh }]" role="progressbar" :aria-labelledby="titleId" aria-valuemin="0" :aria-valuemax="mine.minutes * 60" :aria-valuenow="Math.round(left / 1000)" :aria-valuetext="leftText">
                <span class="focus-timer__fill" :style="{ transform: `scaleX(${left / (mine.minutes * 60_000)})` }" />
            </div>
            <div class="focus-timer__row">
                <p class="focus-timer__left">{{ leftText }}</p>
                <BaseButton variant="ghost" @click="stop">{{ t('focus.timer.stop') }}</BaseButton>
            </div>
            <p v-if="fresh" class="focus-timer__cheer" role="status">{{ cheer }}</p>
        </template>
        <div v-else role="status" class="focus-timer__over">
            <p class="focus-timer__left">{{ t('focus.timer.over') }}</p>
            <div class="focus-timer__buttons">
                <BaseButton variant="secondary" @click="begin(mine.minutes)">{{ t('focus.timer.keepGoing') }}</BaseButton>
                <BaseButton :loading="loading" :disabled="busy" @click="emit('done')">{{ t('focus.done') }}</BaseButton>
                <BaseButton variant="secondary" @click="stop">{{ t('focus.timer.stopHere') }}</BaseButton>
            </div>
        </div>
    </section>
</template>

<style scoped>
.focus-timer { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-3); }
.focus-timer__title { margin: 0; font-size: var(--font-size-md); }
.focus-timer :deep(.button) { min-height: 2.75rem; }
.focus-timer__lengths { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.focus-timer__length {
    min-height: 2.75rem;
    padding: var(--space-1) var(--space-4);
    border: var(--border-width) solid var(--color-border-strong);
    border-radius: var(--radius-pill);
    background: var(--color-surface);
    color: var(--color-ink);
    font-size: var(--font-size-md);
    cursor: pointer;
    transition: border-color var(--transition), background var(--transition);
}
.focus-timer__length:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.focus-timer__length[data-state="on"] { border-color: var(--color-accent); background: var(--color-accent-soft); font-weight: 600; }
.focus-timer__bar { align-self: stretch; height: 0.75rem; overflow: hidden; border-radius: var(--radius-pill); background: var(--color-accent-soft); }
.focus-timer__fill { display: block; height: 100%; background: var(--color-accent); transform-origin: left; transition: transform 1s linear; }
.focus-timer__bar--fresh .focus-timer__fill { animation: focus-grow 400ms ease-out; }
.focus-timer__row { align-self: stretch; display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
.focus-timer__left { margin: 0; overflow-wrap: anywhere; }
.focus-timer__cheer { margin: 0; color: var(--color-muted); animation: fade-in 200ms; }
.focus-timer__over { display: flex; flex-direction: column; gap: var(--space-3); }
.focus-timer__buttons { display: flex; flex-wrap: wrap; gap: var(--space-3); }

@keyframes focus-grow { from { transform: scaleX(0); } }
</style>
