<script setup lang="ts">
import type { Task } from '../../tasks/task.ts';
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui';
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { ChevronRight } from '../../icons.ts';
import BaseButton from '../ui/BaseButton.vue';
import { adhdMode } from '../../composables/useAdhdMode.ts';
import { useTaskActions } from '../../composables/useTaskActions.ts';
import { withStorage } from '../../device/storage.ts';
import { dayBudget, durationWords } from '../../tasks/estimates.ts';

const KEY = 'mossydew.dayBudget';

const props = withDefaults(defineProps<{
    tasks: readonly Task[];
    date: string;
    lowEnergy?: boolean;
    nextId?: string | null;
}>(), { nextId: null });

const { t } = useI18n();
const actions = useTaskActions();

const dismissedOn = ref(withStorage((storage) => storage.getItem(KEY)));
const moving = ref(false);
const line = ref<HTMLElement | null>(null);
const moveButton = ref<InstanceType<typeof BaseButton> | null>(null);
const budget = computed(() => dayBudget(props.tasks, props.date, props.lowEnergy, props.nextId));
const noted = computed(() => budget.value.over && dismissedOn.value !== props.date);
const expanded = ref(false);
const suggestion = computed(() => budget.value.suggestion);
watch(noted, (on) => {
    if (!on) expanded.value = false;
});
const totalText = computed(() => [
    t('today.budget.total', { duration: durationWords(budget.value.total, t) }),
    budget.value.unestimated ? t('today.budget.unestimated', budget.value.unestimated) : '',
    noted.value ? t(props.lowEnergy ? 'today.budget.lowEnergy' : 'today.budget.full') : '',
].filter(Boolean).join(' '));

async function move() {
    const task = suggestion.value;
    if (!task) return;
    moving.value = true;
    const planned = await actions.plan(task, 'tomorrow');
    moving.value = false;
    await nextTick();
    (planned === null ? moveButton.value?.$el : line.value)?.focus();
}

function dismiss() {
    dismissedOn.value = props.date;
    nextTick(() => line.value?.focus());
    withStorage((storage) => storage.setItem(KEY, props.date));
}
</script>

<template>
    <CollapsibleRoot v-if="adhdMode && budget.total" v-model:open="expanded" class="day-budget">
        <div class="day-budget__line">
            <p ref="line" tabindex="-1" aria-live="polite" class="day-budget__total">{{ totalText }}</p>
            <CollapsibleTrigger v-if="noted" class="day-budget__more">{{ t('today.budget.more') }}<ChevronRight size="1rem" aria-hidden="true" /></CollapsibleTrigger>
        </div>
        <CollapsibleContent v-if="noted" role="status" class="day-budget__note">
            <p v-if="suggestion" class="day-budget__suggestion">{{ t('today.budget.suggest', { title: suggestion.title, duration: durationWords(suggestion.estimateMinutes, t) }) }}</p>
            <div class="day-budget__buttons">
                <BaseButton v-if="suggestion" ref="moveButton" variant="secondary" :loading="moving" :aria-label="t('today.budget.moveLabel', { title: suggestion.title })" @click="move">{{ t('today.budget.move') }}</BaseButton>
                <BaseButton variant="ghost" @click="dismiss">{{ t('today.budget.keep') }}</BaseButton>
            </div>
        </CollapsibleContent>
    </CollapsibleRoot>
</template>

<style scoped>
.day-budget { display: flex; flex-direction: column; gap: var(--space-2); }
.day-budget__line { display: flex; flex-wrap: wrap; align-items: center; column-gap: var(--space-3); }
.day-budget__more { display: inline-flex; align-items: center; gap: var(--space-1); min-height: 2.75rem; padding: 0; border: none; border-radius: var(--radius); background: none; color: var(--color-accent-strong); font: inherit; font-weight: 600; white-space: nowrap; cursor: pointer; }
.day-budget__more:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.day-budget__more[data-state="open"] svg { transform: rotate(90deg); }
.day-budget__total { margin: 0; color: var(--color-muted); }
.day-budget__total:focus { outline: none; }
.day-budget__note { display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-3) var(--space-4); border: var(--border-width) solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); }
.day-budget__note[data-state="closed"] { display: none; }
.day-budget__note p { margin: 0; overflow-wrap: anywhere; }
.day-budget__suggestion { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.day-budget__buttons { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.day-budget :deep(.button) { min-height: 2.75rem; }
</style>
