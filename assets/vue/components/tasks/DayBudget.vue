<script setup>
import { computed, nextTick, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import { adhdMode } from '../../composables/useAdhdMode.js';
import { useTaskActions } from '../../composables/useTaskActions.js';
import { dayBudget, durationWords } from '../../tasks/estimates.js';

const KEY = 'mossydew.dayBudget';

const props = defineProps({
    tasks: { type: Array, required: true },
    date: { type: String, required: true },
    lowEnergy: { type: Boolean, default: false },
});

const { t } = useI18n();
const actions = useTaskActions();

function read() {
    try {
        return window.localStorage.getItem(KEY);
    } catch {
        return null;
    }
}

const dismissedOn = ref(read());
const moving = ref(false);
const line = ref(null);
const moveButton = ref(null);
const budget = computed(() => dayBudget(props.tasks, props.date, props.lowEnergy));
const suggestion = computed(() => budget.value.suggestion);
const totalText = computed(() => [
    t('today.budget.total', { duration: durationWords(budget.value.total, t) }),
    budget.value.unestimated ? t('today.budget.unestimated', budget.value.unestimated) : '',
].join(' ').trim());

async function move() {
    moving.value = true;
    const planned = await actions.plan(suggestion.value, 'tomorrow');
    moving.value = false;
    await nextTick();
    (planned === null ? moveButton.value?.$el : line.value)?.focus();
}

function dismiss() {
    dismissedOn.value = props.date;
    nextTick(() => line.value?.focus());
    try {
        window.localStorage.setItem(KEY, props.date);
    } catch {
        return;
    }
}
</script>

<template>
    <div v-if="adhdMode && budget.total" class="day-budget">
        <p ref="line" tabindex="-1" aria-live="polite" class="day-budget__total">
            {{ totalText }}
        </p>
        <div v-if="budget.over && dismissedOn !== date" role="status" class="day-budget__note">
            <p>{{ t(lowEnergy ? 'today.budget.lowEnergy' : 'today.budget.full') }}</p>
            <p v-if="suggestion" class="day-budget__suggestion">{{ t('today.budget.suggest', { title: suggestion.title, duration: durationWords(suggestion.estimateMinutes, t) }) }}</p>
            <div class="day-budget__buttons">
                <BaseButton v-if="suggestion" ref="moveButton" variant="secondary" :loading="moving" :aria-label="t('today.budget.moveLabel', { title: suggestion.title })" @click="move">{{ t('today.budget.move') }}</BaseButton>
                <BaseButton variant="ghost" @click="dismiss">{{ t('today.budget.keep') }}</BaseButton>
            </div>
        </div>
    </div>
</template>

<style scoped>
.day-budget { display: flex; flex-direction: column; gap: var(--space-2); }
.day-budget__total { margin: 0; color: var(--color-muted); }
.day-budget__total:focus { outline: none; }
.day-budget__note { display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-3) var(--space-4); border: var(--border-width) solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); }
.day-budget__note p { margin: 0; overflow-wrap: anywhere; }
.day-budget__suggestion { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.day-budget__buttons { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.day-budget :deep(.button) { min-height: 2.75rem; }
</style>
