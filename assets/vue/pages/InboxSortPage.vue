<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue';
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import DurationChips from '../components/tasks/DurationChips.vue';
import QuadrantTag from '../components/tasks/QuadrantTag.vue';
import { useApi } from '../composables/useApi.js';
import { useDates } from '../composables/useDates.js';
import { useDueLabel } from '../composables/useDueLabel.js';
import { useProjects } from '../composables/useProjects.js';
import { useTaskActions } from '../composables/useTaskActions.js';
import { useToast } from '../composables/useToast.js';
import { movePayload } from '../tasks/bulk.js';
import { addDays, isOverdue, nextMonday } from '../tasks/days.js';
import { pendingDeletes } from '../tasks/pendingDeletes.js';
import { quadrantFor } from '../tasks/quadrants.js';
import { putBack, sortQueue } from '../tasks/sortQueue.js';

const { t } = useI18n();
const router = useRouter();
const api = useApi();
const actions = useTaskActions();
const toast = useToast();
const dates = useDates();
const { dueLabel } = useDueLabel();
const { projects, byId } = useProjects();

const queue = ref(null);
const position = ref(0);
const busy = ref(false);
const step = ref('choose');
const important = ref(null);
const title = ref(null);
const question = ref(null);
const end = ref(null);
const moved = ref('');
const moveTrigger = ref(null);

api.get('/api/tasks/inbox')
    .then((tasks) => { queue.value = sortQueue(tasks, window.history.state?.ids ?? null); })
    .catch((error) => { queue.value = []; toast.error(error.message); });

const current = computed(() => queue.value?.[position.value] ?? null);
const days = computed(() => [
    ['today', 'today', dates.today.value],
    ['tomorrow', 'tomorrow', addDays(dates.today.value, 1)],
    ['next_week', 'nextWeek', nextMonday(dates.today.value)],
]);
const finished = computed(() => (queue.value?.length && !current.value ? `${t('inbox.sort.done.title')}. ${t('inbox.sort.done.text')}` : ''));
const project = computed(() => byId.value.get(current.value?.projectId) ?? null);
const deadline = computed(() => (current.value?.dueOn ? dueLabel(current.value.dueOn, isOverdue(current.value, dates.today.value)) : null));

watch(() => current.value?.id, () => {
    moved.value = '';
    step.value = 'choose';
    nextTick(() => title.value?.focus());
});

watch(step, (value) => nextTick(() => (value === 'choose' ? title : question).value?.focus()));

watch(current, (value) => {
    if (!value && queue.value?.length) nextTick(() => end.value?.querySelector('button')?.focus());
});

async function decide(request) {
    busy.value = true;
    const result = await request();
    busy.value = false;
    if (result !== null) position.value += 1;
}

const plan = (when) => decide(() => actions.plan(current.value, when));

async function move(projectId) {
    if (projectId === current.value.projectId) return;
    busy.value = true;
    const updated = await actions.edit(current.value, movePayload(current.value, projectId));
    busy.value = false;
    nextTick(() => moveTrigger.value?.focus());
    if (!updated) return;
    queue.value[position.value] = updated;
    moved.value = t('inbox.sort.moved', { project: byId.value.get(projectId)?.name ?? '' });
}

const someday = () => { position.value += 1; };

function ask(answer) {
    important.value = answer;
    step.value = 'urgent';
}

async function classify(urgent) {
    busy.value = true;
    const updated = await actions.classify(current.value, quadrantFor(important.value, urgent));
    busy.value = false;
    if (updated) queue.value[position.value] = updated;
    step.value = 'choose';
}

function remove() {
    const task = current.value;
    position.value += 1;
    pendingDeletes.add(task.id);
    toast.success(t('tasks.deleted', { title: task.title }), {
        label: t('ui.toast.undo'),
        run: () => {
            pendingDeletes.delete(task.id);
            const restored = putBack(queue.value, position.value, task.id);
            queue.value = restored.queue;
            position.value = restored.position;
        },
        expire: () => api.del(`/api/tasks/${task.id}`).catch((error) => {
            pendingDeletes.delete(task.id);
            toast.error(error.message);
        }),
    });
}

const picked = reactive(new Map());
let saving = Promise.resolve();
const estimateShown = computed(() => (picked.has(current.value?.id) ? picked.get(current.value.id) : current.value?.estimateMinutes ?? null));

function estimate(minutes) {
    const task = current.value;
    picked.set(task.id, minutes);
    saving = saving.then(() => saveEstimate(task, minutes));
}

async function saveEstimate(task, minutes) {
    if (picked.get(task.id) !== minutes) return;
    const updated = await actions.estimate(task, minutes);
    if (picked.get(task.id) !== minutes) return;
    picked.delete(task.id);
    const index = updated ? queue.value.findIndex((each) => each.id === task.id) : -1;
    if (index !== -1) queue.value[index] = updated;
}
</script>

<template>
    <div class="page">
        <p class="visually-hidden" role="status" data-test="sort-status">{{ finished || moved }}</p>
        <PageHeader :title="t('inbox.sort.title')" :subtitle="t('inbox.sort.subtitle')">
            <BaseButton variant="secondary" class="sort__stop" data-test="sort-stop" @click="router.push('/inbox')">{{ t('inbox.sort.stop') }}</BaseButton>
        </PageHeader>
        <template v-if="queue">
            <EmptyState v-if="!queue.length" :title="t('inbox.sort.empty.title')" :hint="t('inbox.sort.empty.hint')">
                <BaseButton class="sort__back" @click="router.push('/inbox')">{{ t('inbox.sort.backToInbox') }}</BaseButton>
            </EmptyState>
            <EmptyState v-else-if="!current" :title="t('inbox.sort.done.title')" :hint="t('inbox.sort.done.text')">
                <div ref="end" class="sort__end">
                    <BaseButton class="sort__back" @click="router.push('/inbox')">{{ t('inbox.sort.backToInbox') }}</BaseButton>
                    <BaseButton variant="secondary" class="sort__back" @click="router.push('/')">{{ t('inbox.sort.seeToday') }}</BaseButton>
                </div>
            </EmptyState>
            <template v-else>
                <div class="sort__progress">
                    <p class="tabular" aria-live="polite" data-test="sort-progress">{{ t('inbox.sort.progress', { current: position + 1, total: queue.length }) }}</p>
                    <div class="sort__bar" aria-hidden="true"><span :style="{ width: `${(position / queue.length) * 100}%` }" /></div>
                </div>
                <article :key="current.id" class="sort__card" data-test="sort-card">
                    <h2 ref="title" tabindex="-1" class="sort__title">{{ current.title }}</h2>
                    <p v-if="deadline || current.subtaskCount" class="sort__meta">
                        <span v-if="deadline">{{ deadline }}</span>
                        <span v-if="current.subtaskCount">{{ t('inbox.sort.subtasks', current.subtaskCount) }}</span>
                    </p>
                    <p v-if="current.notes" class="sort__notes">{{ current.notes }}</p>
                    <div v-if="project || current.quadrant" class="sort__tags">
                        <span v-if="project" class="sort__project" data-test="sort-project" :style="{ '--project': `var(--project-${project.color})` }">{{ project.name }}</span>
                        <QuadrantTag v-if="current.quadrant" :quadrant="current.quadrant" />
                    </div>
                    <div class="sort__estimate">
                        <p class="sort__estimate-label"><span>{{ t('inbox.sort.estimate') }}</span><span class="sort__optional">{{ t('inbox.sort.optional') }}</span></p>
                        <DurationChips :model-value="estimateShown" :label="t('inbox.sort.estimate')" :disabled="busy" @update:model-value="estimate" />
                    </div>
                </article>
                <template v-if="step === 'choose'">
                    <h3 class="sort__heading">{{ t('inbox.sort.when') }}</h3>
                    <div class="sort__grid">
                        <button v-for="[when, key, day] in days" :key="when" type="button" class="sort__option" :disabled="busy" @click="plan(when)">
                            <span class="sort__option-title">{{ t(`inbox.sort.${key}`) }}</span>
                            <span class="sort__option-hint">{{ dates.short(day) }}</span>
                        </button>
                        <button type="button" class="sort__option" :disabled="busy" @click="someday">
                            <span class="sort__option-title">{{ t('inbox.sort.someday') }}</span>
                            <span class="sort__option-hint">{{ t('inbox.sort.somedayHint') }}</span>
                        </button>
                    </div>
                    <div class="sort__grid">
                        <button type="button" class="sort__option" :disabled="busy" @click="step = 'important'">
                            <span class="sort__option-title">{{ t('inbox.sort.important') }}</span>
                            <span class="sort__option-hint">{{ t('inbox.sort.importantHint') }}</span>
                        </button>
                        <DropdownMenuRoot v-if="projects.length" :modal="false">
                            <DropdownMenuTrigger as-child>
                                <button ref="moveTrigger" type="button" class="sort__option" :disabled="busy"><span class="sort__option-title">{{ t('inbox.sort.move') }}</span></button>
                            </DropdownMenuTrigger>
                            <DropdownMenuPortal>
                                <DropdownMenuContent class="popover" :side-offset="6">
                                    <DropdownMenuItem v-for="project in projects" :key="project.id" class="popover__item" @select="move(project.id)">{{ project.name }}</DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenuPortal>
                        </DropdownMenuRoot>
                        <button type="button" class="sort__option sort__option--danger" :disabled="busy" @click="remove">
                            <span class="sort__option-title">{{ t('inbox.sort.delete') }}</span>
                        </button>
                    </div>
                </template>
                <template v-else>
                    <h3 ref="question" tabindex="-1" class="sort__question">{{ t(step === 'important' ? 'inbox.sort.isImportant' : 'inbox.sort.isUrgent') }}</h3>
                    <div class="sort__yes-no">
                        <button type="button" class="sort__option" :disabled="busy" @click="step === 'important' ? ask(true) : classify(true)"><span class="sort__option-title">{{ t('inbox.sort.yes') }}</span></button>
                        <button type="button" class="sort__option" :disabled="busy" @click="step === 'important' ? ask(false) : classify(false)"><span class="sort__option-title">{{ t('inbox.sort.no') }}</span></button>
                    </div>
                    <BaseButton variant="ghost" class="sort__back-step" :disabled="busy" @click="step = 'choose'">{{ t('inbox.sort.back') }}</BaseButton>
                </template>
            </template>
        </template>
    </div>
</template>

<style scoped>
.sort__stop.button, .sort__back.button { min-height: 2.75rem; }
.sort__back-step.button { align-self: flex-start; min-height: 2.75rem; }
.sort__end { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--space-2); margin-top: var(--space-3); }
.sort__progress { display: flex; flex-direction: column; gap: var(--space-2); max-width: 40rem; color: var(--color-muted); }
.sort__bar { height: 0.375rem; border-radius: var(--radius-pill); background: var(--color-border); }
.sort__bar span { display: block; height: 100%; border-radius: inherit; background: var(--color-accent); }
.sort__card { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-2); max-width: 40rem; padding: var(--space-5); border: var(--border-width) solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); }
.sort__title { font-family: var(--font-display); font-weight: var(--font-display-weight); font-size: 1.75rem; overflow-wrap: anywhere; outline: none; }
.sort__meta { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-3); color: var(--color-muted); font-size: var(--font-size-sm); }
.sort__notes { display: -webkit-box; overflow: hidden; color: var(--color-muted); overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.sort__tags { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1) var(--space-3); }
.sort__project { display: inline-flex; align-items: center; gap: var(--space-1); color: var(--color-muted); font-size: var(--font-size-sm); overflow-wrap: anywhere; }
.sort__project::before { content: ""; flex: none; width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--project); }
.sort__estimate { display: flex; flex-direction: column; gap: var(--space-2); width: 100%; margin-top: var(--space-2); }
.sort__estimate-label { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2); }
.sort__optional { color: var(--color-muted); font-size: var(--font-size-sm); }
.sort__heading, .sort__question { font-size: 1.25rem; }
.sort__question { outline: none; }
.sort__grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-2); max-width: 40rem; }
.sort__yes-no { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-2); max-width: 40rem; }
.sort__option { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: var(--space-1); width: 100%; min-height: 3.5rem; padding: var(--space-3) var(--space-4); border: var(--border-width) solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); font: inherit; text-align: left; cursor: pointer; transition: transform 120ms ease-out; }
.sort__option:active:not(:disabled) { transform: scale(0.97); }
.sort__option:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.sort__option:disabled { cursor: default; }
.sort__option-title { color: var(--color-ink); font-weight: 600; }
.sort__option-hint { color: var(--color-muted); font-size: var(--font-size-sm); overflow-wrap: anywhere; }
.sort__option--danger { border-color: transparent; background: none; }
.sort__option--danger .sort__option-title { color: var(--color-danger); }

@media (min-width: 40rem) {
    .sort__grid { grid-template-columns: repeat(4, 1fr); }
}

@media (hover: hover) {
    .sort__option:hover:not(:disabled) { background: var(--color-hover); }
}

@media (prefers-reduced-motion: no-preference) {
    .sort__card { animation: sort-in 160ms ease-out; }
}

@media (prefers-reduced-motion: reduce) {
    .sort__option { transition: none; }
    .sort__option:active:not(:disabled) { transform: none; }
}

@keyframes sort-in { from { opacity: 0; transform: translateY(0.5rem); } }
</style>
