<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import BaseModal from '../ui/BaseModal.vue';
import { useDates } from '../../composables/useDates.js';
import { useTaskActions } from '../../composables/useTaskActions.js';
import { canMakeSmaller, hasOpenSubtasks } from '../../tasks/subtasks.js';

const OPTIONS = ['big', 'start', 'boring', 'scary', 'notToday'];

const props = defineProps({
    task: { type: Object, required: true },
    step: { type: Object, default: null },
});
const open = defineModel('open', { type: Boolean, required: true });
const emit = defineEmits(['steps', 'five', 'stop', 'moved']);

const { t } = useI18n();
const dates = useDates();
const actions = useTaskActions();
const view = ref('options');
const from = ref(null);
const lead = ref(null);
const planning = ref(null);
const buttons = {};
let handover = false;

const splittable = computed(() => canMakeSmaller(props.task));
const whole = computed(() => (props.task.parentId ? { id: props.task.parentId, title: props.task.parentTitle } : props.task));
const withSteps = computed(() => Boolean(props.task.parentId) || hasOpenSubtasks(props.task));
const choices = computed(() => (props.task.parentId || (props.task.dueOn && props.task.dueOn <= dates.today.value) ? ['tomorrow', 'next_week'] : ['tomorrow', 'next_week', 'none']));

watch(open, (value) => {
    if (value) view.value = 'options';
});
watch(lead, (element) => element?.focus());

const hint = (option) => (['big', 'start'].includes(option) && !splittable.value ? t('focus.stuck.stepNow', { title: (props.step ?? props.task).title }) : t(`focus.stuck.${option}.hint`));
const label = (when) => t(when === 'none' ? 'focus.stuck.none' : `tasks.plan.${when}`);

function five() {
    open.value = false;
    emit('five');
}

function smallest() {
    if (!splittable.value) return five();
    handover = true;
    open.value = false;
}

function closed(event) {
    if (!handover) return;
    handover = false;
    event.preventDefault();
    emit('steps');
}

function choose(option) {
    if (option === 'boring') return five();
    if (option === 'scary' || option === 'notToday') {
        from.value = option;
        view.value = option;
        return;
    }
    smallest();
}

async function back() {
    view.value = 'options';
    await nextTick();
    buttons[from.value]?.focus();
}

function stop() {
    open.value = false;
    emit('stop');
}

async function plan(when) {
    planning.value = when;
    const planned = await actions.plan({ id: whole.value.id }, when, null, true);
    planning.value = null;
    if (planned === null) return;
    open.value = false;
    emit('moved', when);
}
</script>

<template>
    <BaseModal v-model:open="open" :title="t('focus.stuck.open')" @close-auto-focus="closed">
        <div class="stuck-sheet">
            <template v-if="view === 'options'">
                <p class="stuck-sheet__muted">{{ t('focus.stuck.intro') }}</p>
                <div class="stuck-sheet__options">
                    <button v-for="option in OPTIONS" :key="option" :ref="(element) => { buttons[option] = element; }" type="button" class="stuck-sheet__option" @click="choose(option)">
                        <span class="stuck-sheet__title">{{ t(`focus.stuck.${option}.title`) }}</span>
                        <span class="stuck-sheet__hint">{{ hint(option) }}</span>
                    </button>
                </div>
            </template>
            <template v-else-if="view === 'scary'">
                <p ref="lead" tabindex="-1" class="stuck-sheet__lead stuck-sheet__reframe">{{ t('focus.stuck.reframe') }}</p>
                <p class="stuck-sheet__muted">{{ t('focus.stuck.fine') }}</p>
                <div class="stuck-sheet__actions">
                    <BaseButton @click="smallest">{{ t(splittable ? 'focus.stuck.smallest' : 'focus.stuck.fiveMinutes') }}</BaseButton>
                    <BaseButton variant="secondary" @click="stop">{{ t('focus.stuck.stop') }}</BaseButton>
                    <BaseButton variant="ghost" @click="back">{{ t('focus.stuck.back') }}</BaseButton>
                </div>
            </template>
            <template v-else>
                <p ref="lead" tabindex="-1" class="stuck-sheet__lead">{{ t('focus.stuck.when', { title: whole.title }) }}</p>
                <p v-if="withSteps" class="stuck-sheet__muted">{{ t('focus.stuck.withSteps') }}</p>
                <div class="stuck-sheet__options">
                    <BaseButton v-for="when in choices" :key="when" variant="secondary" class="stuck-sheet__choice" :loading="planning === when" :disabled="planning !== null" @click="plan(when)">{{ label(when) }}</BaseButton>
                </div>
                <BaseButton variant="ghost" :disabled="planning !== null" @click="back">{{ t('focus.stuck.back') }}</BaseButton>
            </template>
        </div>
    </BaseModal>
</template>

<style scoped>
.stuck-sheet { display: flex; flex-direction: column; gap: var(--space-3); }
.stuck-sheet :deep(.button) { min-height: 2.75rem; }
.stuck-sheet__muted { margin: 0; color: var(--color-muted); }
.stuck-sheet__options { display: flex; flex-direction: column; gap: var(--space-2); }
.stuck-sheet__option { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-1); width: 100%; min-height: 3.5rem; padding: var(--space-3) var(--space-4); border: var(--border-width) solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); font: inherit; text-align: left; cursor: pointer; }
.stuck-sheet__option:active { background: var(--color-hover); }
.stuck-sheet__option:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.stuck-sheet__title { color: var(--color-ink); font-weight: 600; }
.stuck-sheet__hint { color: var(--color-muted); font-size: var(--font-size-sm); overflow-wrap: anywhere; }
.stuck-sheet__lead { margin: 0; color: var(--color-ink); overflow-wrap: anywhere; }
.stuck-sheet__lead:focus { outline: none; }
.stuck-sheet__reframe { font-size: 1.25rem; }
.stuck-sheet__actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.stuck-sheet__actions :deep(.button) { flex: 1 1 auto; }
.stuck-sheet .stuck-sheet__choice { width: 100%; min-height: 3.5rem; justify-content: flex-start; }

@media (max-width: 30rem) {
    .stuck-sheet__actions { flex-direction: column; }
}
</style>
