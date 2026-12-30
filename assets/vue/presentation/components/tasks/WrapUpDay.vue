<script lang="ts">
import type { Task } from '../../../domain/tasks/task.ts';
import { ref } from 'vue';

const running = ref(false);
</script>

<script setup lang="ts">
import { computed, nextTick, ref as localRef, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import { useApi } from '../../../infrastructure/useApi.ts';
import { useDates } from '../../../application/useDates.ts';
import { settling } from '../../../application/useTaskCompletion.ts';
import { useTaskPlanning } from '../../../application/useTaskPlanning.ts';
import { timezone } from '../../../application/useTimezone.ts';
import { useToast } from '../../../application/useToast.ts';
import { runEach } from '../../../domain/tasks/bulk.ts';
import { isEvening, wrapUp } from '../../../domain/tasks/wrapUp.ts';
import { describeError } from '../../../application/describeError.ts';

const props = defineProps<{
    tasks: readonly Task[];
    date: string;
}>();
const emit = defineEmits<{ done: [] }>();

const { t } = useI18n();
const api = useApi();
const toast = useToast();
const planning = useTaskPlanning();

const { now } = useDates();

const button = localRef<InstanceType<typeof BaseButton> | null>(null);
const hintId = useId();
const split = computed(() => wrapUp(props.tasks, props.date, settling));
const evening = computed(() => isEvening(now.value, timezone.value));
const sentence = (...parts: (string | false | 0 | null | undefined)[]) => parts.filter(Boolean).join(' ');
const hint = computed(() => sentence(t('today.wrapUp.hint', split.value.move.length), split.value.due && t('today.wrapUp.dueStay')));

async function undo(date: string, ids: string[]) {
    running.value = true;
    const { done, failed, error } = await runEach(ids, (id) => api.post(`/api/tasks/${id}/plan`, { when: 'date', date }));
    if (failed) toast.error(t('tasks.bulk.partial', { done, failed, error: describeError(error) }));
    else toast.success(t('today.adhd.undone'));
    running.value = false;
}

async function run() {
    if (running.value) return;
    const { due } = split.value;
    running.value = true;
    const result = await planning.wrapUpDay();
    running.value = false;
    if (result === null) {
        await nextTick();
        button.value?.$el.focus();
        return;
    }
    if (!result.ids.length) {
        toast.info(t('today.wrapUp.nothing'));
        return;
    }
    toast.success(sentence(t('today.wrapUp.done', result.ids.length), due && t('today.wrapUp.stayed', due)), { label: t('ui.toast.undo'), run: () => undo(result.date, result.ids) });
    emit('done');
}
</script>

<template>
    <div v-if="split.move.length" class="wrap-up">
        <BaseButton ref="button" :variant="evening ? 'secondary' : 'ghost'" class="wrap-up__button" :loading="running" :aria-describedby="hintId" @click="run">{{ t('today.wrapUp.button') }}</BaseButton>
        <p :id="hintId" class="wrap-up__hint">{{ hint }}</p>
    </div>
</template>

<style scoped>
.wrap-up { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); }
.wrap-up__hint { margin: 0; color: var(--color-muted); font-size: var(--font-size-sm); overflow-wrap: anywhere; }
.wrap-up__button.button { min-height: 2.75rem; min-width: 2.75rem; }
</style>
