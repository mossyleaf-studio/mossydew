<script setup lang="ts">
import type { Task } from '../../../domain/tasks/task.ts';
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseModal from '../ui/BaseModal.vue';
import { useApi } from '../../../infrastructure/useApi.ts';
import { useTaskPlanning } from '../../../application/useTaskPlanning.ts';
import { useToast } from '../../../application/useToast.ts';
import { runEach } from '../../../domain/tasks/bulk.ts';
import { describeError } from '../../../application/describeError.ts';

const props = defineProps<{
    tasks: readonly Task[];
}>();
const open = defineModel<boolean>('open', { required: true });
const running = defineModel<boolean>('running', { default: false });

const { t } = useI18n();
const api = useApi();
const toast = useToast();
const planning = useTaskPlanning();

const count = ref(props.tasks.length);
watch(() => props.tasks.length, (n) => {
    if (n) count.value = n;
    else open.value = false;
});

const OPTIONS = ['today', 'spread', 'unplan'] as const;

type Moved = Pick<Task, 'id' | 'plannedOn'>;

const plan = (task: Moved, when: string, date: string | null = null) => api.post(`/api/tasks/${task.id}/plan`, { when, date });

async function unplan(snapshot: Moved[]) {
    const report = await runEach(snapshot, (task) => plan(task, 'none'));
    if (report.failed) toast.error(t('tasks.bulk.partial', { done: report.done, failed: report.failed, error: describeError(report.error) }));
    return report.passed;
}

const RUN = {
    today: async (snapshot: Moved[]) => ((await planning.moveOverdueToToday()) === null ? [] : snapshot),
    spread: async (snapshot: Moved[]) => ((await planning.spreadEarlier()) === null ? [] : snapshot),
    unplan,
};

async function undo(snapshot: Moved[]) {
    running.value = true;
    const { done, failed, error } = await runEach(snapshot, (task) => plan(task, 'date', task.plannedOn));
    if (failed) toast.error(t('tasks.bulk.partial', { done, failed, error: describeError(error) }));
    else toast.success(t('today.adhd.undone'));
    running.value = false;
}

async function choose(option: (typeof OPTIONS)[number]) {
    if (running.value) return;
    const snapshot = props.tasks.map(({ id, plannedOn }) => ({ id, plannedOn }));
    open.value = false;
    running.value = true;
    const moved = await RUN[option](snapshot);
    running.value = false;
    if (moved.length) toast.success(t(`today.adhd.toast.${option}`, moved.length), { label: t('ui.toast.undo'), run: () => undo(moved) });
}
</script>

<template>
    <BaseModal v-model:open="open" :title="t('today.adhd.freshStart')">
        <p class="fresh-start__intro">{{ t('today.adhd.intro', count) }}</p>
        <div class="fresh-start__options">
            <button v-for="option in OPTIONS" :key="option" type="button" class="option-card fresh-start__option" @click="choose(option)">
                <span class="option-card__title">{{ t(`today.adhd.options.${option}.title`, count) }}</span>
                <span class="option-card__hint">{{ t(`today.adhd.options.${option}.hint`, count) }}</span>
            </button>
        </div>
    </BaseModal>
</template>

<style scoped>
.fresh-start__intro { color: var(--color-muted); }
.fresh-start__options { display: flex; flex-direction: column; gap: var(--space-2); margin-top: var(--space-3); }
</style>
