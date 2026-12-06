<script setup>
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseModal from '../ui/BaseModal.vue';
import { useApi } from '../../composables/useApi.js';
import { useTaskActions } from '../../composables/useTaskActions.js';
import { useToast } from '../../composables/useToast.js';
import { runEach } from '../../tasks/bulk.js';

const props = defineProps({
    tasks: { type: Array, required: true },
});
const open = defineModel('open', { type: Boolean, required: true });

const { t } = useI18n();
const api = useApi();
const toast = useToast();
const actions = useTaskActions();

const count = computed(() => props.tasks.length);
watch(count, (n) => {
    if (n === 0) open.value = false;
});

const OPTIONS = ['today', 'spread', 'unplan'];

const plan = (task, when, date = null) => api.post(`/api/tasks/${task.id}/plan`, { when, date });

async function unplan(snapshot) {
    const report = await runEach(snapshot, (task) => plan(task, 'none'));
    if (report.failed) toast.error(t('tasks.bulk.partial', report));
    return report.failed === 0;
}

const RUN = {
    today: async () => (await actions.moveOverdueToToday()) !== null,
    spread: async () => (await actions.spreadEarlier()) !== null,
    unplan,
};

async function undo(snapshot) {
    const { done, failed, error } = await runEach(snapshot, (task) => plan(task, 'date', task.plannedOn));
    if (failed) toast.error(t('tasks.bulk.partial', { done, failed, error }));
    else toast.success(t('today.adhd.undone'));
}

async function choose(option) {
    const snapshot = props.tasks.map(({ id, plannedOn }) => ({ id, plannedOn }));
    open.value = false;
    if (!(await RUN[option](snapshot))) return;
    toast.success(t(`today.adhd.toast.${option}`, snapshot.length), { label: t('ui.toast.undo'), run: () => undo(snapshot) });
}
</script>

<template>
    <BaseModal v-model:open="open" :title="t('today.adhd.freshStart')">
        <p class="fresh-start__intro">{{ t('today.adhd.intro', count) }}</p>
        <div class="fresh-start__options">
            <button v-for="option in OPTIONS" :key="option" type="button" class="fresh-start__option" @click="choose(option)">
                <span class="fresh-start__title">{{ t(`today.adhd.options.${option}.title`, count) }}</span>
                <span class="fresh-start__hint">{{ t(`today.adhd.options.${option}.hint`, count) }}</span>
            </button>
        </div>
    </BaseModal>
</template>

<style scoped>
.fresh-start__intro { color: var(--color-muted); }
.fresh-start__options { display: flex; flex-direction: column; gap: var(--space-2); margin-top: var(--space-3); }
.fresh-start__option { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-1); width: 100%; min-height: 3.5rem; padding: var(--space-3) var(--space-4); border: var(--border-width) solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); font: inherit; text-align: left; cursor: pointer; }
.fresh-start__option:hover, .fresh-start__option:active { background: var(--color-hover); }
.fresh-start__option:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.fresh-start__title { color: var(--color-ink); font-weight: 600; }
.fresh-start__hint { color: var(--color-muted); font-size: var(--font-size-sm); overflow-wrap: anywhere; }
</style>
