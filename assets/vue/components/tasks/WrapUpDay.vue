<script>
import { ref } from 'vue';

const running = ref(false);
</script>

<script setup>
import { computed, nextTick, onBeforeUnmount, ref as localRef, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import { useApi } from '../../composables/useApi.js';
import { useSession } from '../../composables/useSession.js';
import { settling, useTaskActions } from '../../composables/useTaskActions.js';
import { useToast } from '../../composables/useToast.js';
import { runEach } from '../../tasks/bulk.js';
import { isEvening, wrapUp } from '../../tasks/wrapUp.js';

const props = defineProps({
    tasks: { type: Array, required: true },
    date: { type: String, required: true },
});
const emit = defineEmits(['done']);

const { t } = useI18n();
const api = useApi();
const toast = useToast();
const actions = useTaskActions();
const zone = useSession()?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

const now = localRef(new Date());
const tick = window.setInterval(() => { now.value = new Date(); }, 60_000);
onBeforeUnmount(() => window.clearInterval(tick));

const button = localRef(null);
const hintId = useId();
const split = computed(() => wrapUp(props.tasks, props.date, settling));
const evening = computed(() => isEvening(now.value, zone));
const sentence = (...parts) => parts.filter(Boolean).join(' ');
const hint = computed(() => sentence(t('today.wrapUp.hint', split.value.move.length), split.value.due && t('today.wrapUp.dueStay')));

async function undo(date, ids) {
    running.value = true;
    const { done, failed, error } = await runEach(ids, (id) => api.post(`/api/tasks/${id}/plan`, { when: 'date', date }));
    if (failed) toast.error(t('tasks.bulk.partial', { done, failed, error }));
    else toast.success(t('today.adhd.undone'));
    running.value = false;
}

async function run() {
    if (running.value) return;
    const { due } = split.value;
    running.value = true;
    const result = await actions.wrapUpDay();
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
