<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import BaseModal from '../ui/BaseModal.vue';
import { useDates } from '../../composables/useDates.js';
import { useTaskActions } from '../../composables/useTaskActions.js';
import { canMakeSmaller, hasOpenSubtasks } from '../../tasks/subtasks.js';
import { ignoreWhenUnavailable } from '../../composables/unavailableClick.js';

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
const options = computed(() => (splittable.value ? OPTIONS : ['lost', 'boring', 'scary', 'notToday']));
const whole = computed(() => (props.task.parentId ? { id: props.task.parentId, title: props.task.parentTitle } : props.task));
const withSteps = computed(() => Boolean(props.task.parentId) || hasOpenSubtasks(props.task));
const choices = computed(() => (props.task.parentId || (props.task.dueOn && props.task.dueOn <= dates.today.value) ? ['tomorrow', 'next_week'] : ['tomorrow', 'next_week', 'none']));

watch(open, (value) => {
    if (value) view.value = 'options';
});
watch(lead, (element) => element?.focus());

const hint = (option) => (option === 'lost' ? t('focus.stuck.stepNow', { title: (props.step ?? props.task).title }) : t(`focus.stuck.${option}.hint`));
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
    if (option === 'boring' || option === 'lost') return five();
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
    if (planned === null) {
        await nextTick();
        buttons[when]?.focus();
        return;
    }
    open.value = false;
    emit('moved', when);
}
</script>

<template>
    <BaseModal v-model:open="open" :title="t('focus.stuck.open')" :locked="planning !== null" @close-auto-focus="closed">
        <div class="stuck-sheet">
            <template v-if="view === 'options'">
                <p class="stuck-sheet__muted">{{ t('focus.stuck.intro') }}</p>
                <div class="stuck-sheet__options">
                    <button v-for="option in options" :key="option" :ref="(element) => { buttons[option] = element; }" type="button" class="option-card stuck-sheet__option" @click="choose(option)">
                        <span class="option-card__title">{{ t(`focus.stuck.${option}.title`) }}</span>
                        <span class="option-card__hint">{{ hint(option) }}</span>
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
                    <button v-for="when in choices" :key="when" :ref="(element) => { buttons[when] = element; }" type="button" class="option-card stuck-sheet__choice" :aria-disabled="planning !== null || undefined" @click.capture="ignoreWhenUnavailable" :aria-busy="planning === when || undefined" @click="plan(when)">
                        <span class="option-card__title">{{ label(when) }}</span>
                        <span v-if="planning === when" class="spinner" aria-hidden="true" />
                    </button>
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
.stuck-sheet__lead { margin: 0; color: var(--color-ink); overflow-wrap: anywhere; }
.stuck-sheet__lead:focus { outline: none; }
.stuck-sheet__reframe { font-size: 1.25rem; }
.stuck-sheet__actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.stuck-sheet__actions :deep(.button) { flex: 1 1 auto; }
.stuck-sheet__choice { flex-direction: row; align-items: center; justify-content: space-between; }

@media (max-width: 30rem) {
    .stuck-sheet__actions { flex-direction: column; }
}
</style>
