<script setup lang="ts">
import type { Task } from '../../../domain/tasks/task.ts';
import { computed, nextTick, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import { useDates } from '../../../application/useDates.ts';
import { settling } from '../../../application/useTaskCompletion.ts';
import { timezone } from '../../../application/useTimezone.ts';
import { useWrapUp } from '../../../application/useWrapUp.ts';
import { isEvening, wrapUp } from '../../../domain/tasks/wrapUp.ts';

const props = defineProps<{
    tasks: readonly Task[];
    date: string;
}>();
const emit = defineEmits<{ done: [] }>();

const { t } = useI18n();
const { running, run } = useWrapUp();

const { now } = useDates();

const button = ref<InstanceType<typeof BaseButton> | null>(null);
const hintId = useId();
const split = computed(() => wrapUp(props.tasks, props.date, settling));
const evening = computed(() => isEvening(now.value, timezone.value));
const hint = computed(() => [t('today.wrapUp.hint', split.value.move.length), split.value.due && t('today.wrapUp.dueStay')].filter(Boolean).join(' '));

async function wrap() {
    const outcome = await run(split.value.due);
    if (outcome === 'moved') emit('done');
    if (outcome !== 'failed') return;
    await nextTick();
    button.value?.$el.focus();
}
</script>

<template>
    <div v-if="split.move.length" class="wrap-up">
        <BaseButton ref="button" :variant="evening ? 'secondary' : 'ghost'" class="wrap-up__button" :loading="running" :aria-describedby="hintId" @click="wrap">{{ t('today.wrapUp.button') }}</BaseButton>
        <p :id="hintId" class="wrap-up__hint">{{ hint }}</p>
    </div>
</template>

<style scoped>
.wrap-up { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); }
.wrap-up__hint { margin: 0; color: var(--color-muted); font-size: var(--font-size-sm); overflow-wrap: anywhere; }
.wrap-up__button.button { min-height: 2.75rem; min-width: 2.75rem; }
</style>
