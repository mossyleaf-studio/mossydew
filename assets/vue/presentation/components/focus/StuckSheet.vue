<script setup lang="ts">
import type { Task } from '../../../domain/tasks/task.ts';
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import BaseModal from '../ui/BaseModal.vue';
import { useDates } from '../../../application/useDates.ts';
import { useTaskPlanning } from '../../../application/useTaskPlanning.ts';
import { canMakeSmaller, hasOpenSubtasks } from '../../../domain/tasks/subtasks.ts';
import { ignoreWhenUnavailable } from '../../composables/unavailableClick.ts';

const OPTIONS = ['big', 'start', 'boring', 'scary', 'notToday'] as const;

type Option = (typeof OPTIONS)[number] | 'lost';
type When = 'tomorrow' | 'next_week' | 'none';

const props = withDefaults(defineProps<{
    task: Task;
    step?: Task | null;
}>(), { step: null });
const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{ steps: []; five: []; stop: []; moved: [when: When] }>();

const { t } = useI18n();
const dates = useDates();
const planner = useTaskPlanning();
const view = ref<'options' | 'scary' | 'notToday'>('options');
const from = ref<'scary' | 'notToday' | null>(null);
const lead = ref<HTMLElement | null>(null);
const planning = ref<When | null>(null);
const buttons: Partial<Record<Option | When, HTMLElement | null>> = {};
let handover = false;

const splittable = computed(() => canMakeSmaller(props.task));
const options = computed<readonly Option[]>(() => (splittable.value ? OPTIONS : ['lost', 'boring', 'scary', 'notToday']));
const whole = computed(() => (props.task.parentId ? { id: props.task.parentId, title: props.task.parentTitle } : props.task));
const withSteps = computed(() => Boolean(props.task.parentId) || hasOpenSubtasks(props.task));
const choices = computed<When[]>(() => (props.task.parentId || (props.task.dueOn && props.task.dueOn <= dates.today.value) ? ['tomorrow', 'next_week'] : ['tomorrow', 'next_week', 'none']));

watch(open, (value) => {
    if (value) view.value = 'options';
});
watch(lead, (element) => element?.focus());

const hint = (option: Option) => (option === 'lost' ? t('focus.stuck.stepNow', { title: (props.step ?? props.task).title }) : t(`focus.stuck.${option}.hint`));
const label = (when: When) => t(when === 'none' ? 'focus.stuck.none' : `tasks.plan.${when}`);

function five() {
    open.value = false;
    emit('five');
}

function smallest() {
    if (!splittable.value) return five();
    handover = true;
    open.value = false;
}

function closed(event: Event) {
    if (!handover) return;
    handover = false;
    event.preventDefault();
    emit('steps');
}

function choose(option: Option) {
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
    if (from.value) buttons[from.value]?.focus();
}

function stop() {
    open.value = false;
    emit('stop');
}

async function plan(when: When) {
    planning.value = when;
    const planned = await planner.plan({ id: whole.value.id }, when, null, true);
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
                    <button v-for="option in options" :key="option" :ref="(element) => { buttons[option] = element as HTMLElement | null; }" type="button" class="option-card stuck-sheet__option" @click="choose(option)">
                        <span class="option-card__title">{{ t(`focus.stuck.${option}.title`) }}</span>
                        <span class="option-card__hint">{{ hint(option) }}</span>
                    </button>
                </div>
            </template>
            <template v-else-if="view === 'scary'">
                <p ref="lead" tabindex="-1" class="stuck-sheet__lead stuck-sheet__reframe">{{ t('focus.stuck.reframe') }}</p>
                <p class="stuck-sheet__muted">{{ t('focus.stuck.fine') }}</p>
            </template>
            <template v-else>
                <p ref="lead" tabindex="-1" class="stuck-sheet__lead">{{ t('focus.stuck.when', { title: whole.title }) }}</p>
                <p v-if="withSteps" class="stuck-sheet__muted">{{ t('focus.stuck.withSteps') }}</p>
                <div class="stuck-sheet__options">
                    <button v-for="when in choices" :key="when" :ref="(element) => { buttons[when] = element as HTMLElement | null; }" type="button" class="option-card stuck-sheet__choice" :aria-disabled="planning !== null || undefined" @click.capture="ignoreWhenUnavailable" :aria-busy="planning === when || undefined" @click="plan(when)">
                        <span class="option-card__title">{{ label(when) }}</span>
                        <span v-if="planning === when" class="spinner" aria-hidden="true" />
                    </button>
                </div>
            </template>
        </div>
        <template v-if="view !== 'options'" #footer>
            <BaseButton variant="ghost" :disabled="planning !== null" @click="back">{{ t('focus.stuck.back') }}</BaseButton>
            <template v-if="view === 'scary'">
                <BaseButton variant="secondary" @click="stop">{{ t('focus.stuck.stop') }}</BaseButton>
                <BaseButton @click="smallest">{{ t(splittable ? 'focus.stuck.smallest' : 'focus.stuck.fiveMinutes') }}</BaseButton>
            </template>
        </template>
    </BaseModal>
</template>

<style scoped>
.stuck-sheet { display: flex; flex-direction: column; gap: var(--space-3); }
.stuck-sheet__muted { margin: 0; color: var(--color-muted); }
.stuck-sheet__options { display: flex; flex-direction: column; gap: var(--space-2); }
.stuck-sheet__lead { margin: 0; color: var(--color-ink); overflow-wrap: anywhere; }
.stuck-sheet__lead:focus { outline: none; }
.stuck-sheet__reframe { font-size: 1.25rem; }
.stuck-sheet__choice { flex-direction: row; align-items: center; justify-content: space-between; }
</style>
