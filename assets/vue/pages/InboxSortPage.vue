<script setup lang="ts">
import { useLoad } from '../composables/useLoad.ts';
import { computed, nextTick, reactive, ref, watch } from 'vue';
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import DurationChips from '../components/tasks/DurationChips.vue';
import { adhdMode } from '../composables/useAdhdMode.ts';
import { useApi } from '../composables/useApi.ts';
import { useDates } from '../composables/useDates.ts';
import { useDueLabel } from '../composables/useDueLabel.ts';
import { useProjects } from '../composables/useProjects.ts';
import { useTaskActions } from '../composables/useTaskActions.ts';
import { useToast } from '../composables/useToast.ts';
import { movePayload } from '../tasks/bulk.ts';
import { addDays, isOverdue, nextMonday } from '../tasks/days.ts';
import { pendingDeletes } from '../tasks/pendingDeletes.ts';
import { QUADRANTS } from '../tasks/quadrants.ts';
import { putBack, sortQueue } from '../tasks/sortQueue.ts';
import { ignoreWhenUnavailable } from '../composables/unavailableClick.ts';
import type { Task } from '../tasks/task.ts';

const { t } = useI18n();
const router = useRouter();
const api = useApi();
const actions = useTaskActions();
const toast = useToast();
const dates = useDates();
const { dueLabel } = useDueLabel();
const { projects, byId } = useProjects();

const queue = ref<Task[] | null>(null);
const position = ref(0);
const busy = ref(false);
const title = ref<HTMLElement | null>(null);
const end = ref<HTMLElement | null>(null);
const moved = ref('');

function askedIds() {
    const state: unknown = window.history.state;
    if (typeof state !== 'object' || !state || !('ids' in state) || !Array.isArray(state.ids)) return null;
    return state.ids.filter((id): id is string => typeof id === 'string');
}

const inbox = ref<Task[] | null>(null);
useLoad('/api/tasks/inbox', inbox);
watch(inbox, (tasks) => { if (tasks && !queue.value) queue.value = sortQueue(tasks, askedIds()); }, { immediate: true });

const current = computed(() => queue.value?.[position.value] ?? null);
const days = computed((): [when: string, key: string, day: string][] => [
    ['today', 'today', dates.today.value],
    ['tomorrow', 'tomorrow', addDays(dates.today.value, 1)],
    ['next_week', 'nextWeek', nextMonday(dates.today.value)],
]);
const finished = computed(() => (queue.value?.length && !current.value ? `${t('inbox.sort.done.title')}. ${t('inbox.sort.done.text')}` : ''));
const place = computed(() => current.value?.projectId ?? 'inbox');
const deadline = computed(() => (current.value?.dueOn ? dueLabel(current.value.dueOn, isOverdue(current.value, dates.today.value)) : null));

watch(() => current.value?.id, () => {
    moved.value = '';
    nextTick(() => title.value?.focus());
});

watch(current, (value) => {
    if (!value && queue.value?.length) nextTick(() => end.value?.querySelector('button')?.focus());
});

async function decide(request: () => Promise<unknown>) {
    busy.value = true;
    const result = await request();
    busy.value = false;
    if (result !== null) position.value += 1;
}

function plan(when: string) {
    const task = current.value;
    if (task) decide(() => actions.plan(task, when));
}

let tapped: HTMLButtonElement | null = null;
const remember = (event: Event) => { tapped = event.target instanceof Element ? event.target.closest('button') : null; };

async function save(request: () => Promise<Task | null>) {
    const chip = tapped;
    busy.value = true;
    const updated = await request();
    busy.value = false;
    nextTick(() => chip?.focus({ preventScroll: true }));
    if (updated && queue.value) queue.value[position.value] = updated;
    return updated;
}

async function move(value: unknown) {
    const task = current.value;
    if (!task || typeof value !== 'string' || !value || value === place.value) return;
    const projectId = value === 'inbox' ? null : value;
    if (!await save(() => actions.edit(task, movePayload(task, projectId)))) return;
    moved.value = projectId ? t('inbox.sort.moved', { project: byId.value.get(projectId)?.name ?? '' }) : t('inbox.sort.movedToInbox');
}

function classify(quadrant: unknown) {
    const task = current.value;
    if (task) save(() => actions.classify(task, QUADRANTS.find((known) => known.value === quadrant)?.value ?? null));
}

const someday = () => { position.value += 1; };

function remove() {
    const task = current.value;
    if (!task) return;
    position.value += 1;
    pendingDeletes.add(task.id);
    toast.success(t('tasks.deleted', { title: task.title }), {
        label: t('ui.toast.undo'),
        run: () => {
            pendingDeletes.delete(task.id);
            if (!queue.value) return;
            const restored = putBack(queue.value, position.value, task.id);
            queue.value = restored.queue;
            position.value = restored.position;
        },
        expire: () => api.del(`/api/tasks/${task.id}`).catch((error) => {
            pendingDeletes.delete(task.id);
            toast.error((error as Error).message);
        }),
    });
}

const picked = reactive(new Map<string, number | null>());
let saving = Promise.resolve();
const estimateShown = computed(() => (picked.has(current.value?.id ?? '') ? picked.get(current.value?.id ?? '') ?? null : current.value?.estimateMinutes ?? null));

function estimate(minutes: number | null) {
    const task = current.value;
    if (!task) return;
    picked.set(task.id, minutes);
    saving = saving.then(() => saveEstimate(task, minutes));
}

async function saveEstimate(task: Task, minutes: number | null) {
    if (picked.get(task.id) !== minutes) return;
    const updated = await actions.estimate(task, minutes);
    if (picked.get(task.id) !== minutes) return;
    picked.delete(task.id);
    if (!updated || !queue.value) return;
    const index = queue.value.findIndex((each) => each.id === task.id);
    if (index !== -1) queue.value[index] = updated;
}
</script>

<template>
    <div class="page">
        <p class="visually-hidden" role="status" data-test="sort-status">{{ finished || moved }}</p>
        <PageHeader :title="t('inbox.sort.title')" :subtitle="t('inbox.sort.subtitle')">
            <BaseButton variant="secondary" data-test="sort-stop" @click="router.push('/inbox')">{{ t('inbox.sort.stop') }}</BaseButton>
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
                </article>
                <div class="sort__more">
                    <div class="sort__more-head">
                        <h3 class="sort__heading sort__heading--muted">{{ t('inbox.sort.optional') }}</h3>
                        <p class="sort__hint">{{ t('inbox.sort.optionalHint') }}</p>
                    </div>
                    <div v-if="projects.length" class="sort__row">
                        <p class="sort__label">{{ t('inbox.sort.project') }}</p>
                        <ToggleGroupRoot type="single" :model-value="place" :aria-label="t('inbox.sort.project')" :disabled="busy" class="sort__chips" data-test="sort-project" @click.capture="remember" @update:model-value="move">
                            <ToggleGroupItem value="inbox" class="chip sort__chip"><span class="sort__chip-name">{{ t('inbox.sort.inbox') }}</span></ToggleGroupItem>
                            <ToggleGroupItem v-for="project in projects" :key="project.id" :value="project.id" class="chip sort__chip sort__chip--dot" :style="{ '--dot': `var(--project-${project.color})` }"><span class="sort__chip-name" :title="project.name">{{ project.name }}</span></ToggleGroupItem>
                        </ToggleGroupRoot>
                    </div>
                    <div class="sort__row">
                        <p class="sort__label">{{ t('inbox.sort.important') }}</p>
                        <ToggleGroupRoot type="single" :model-value="current.quadrant ?? ''" :aria-label="t('inbox.sort.important')" :disabled="busy" class="sort__chips" @click.capture="remember" @update:model-value="classify">
                            <ToggleGroupItem v-for="{ value } in QUADRANTS" :key="value" :value="value" class="chip sort__chip sort__chip--dot" :style="{ '--dot': `var(--quadrant-${value.replace('_', '-')})` }"><span class="sort__chip-name">{{ t(`matrix.quadrants.${value}.plain`) }}</span></ToggleGroupItem>
                        </ToggleGroupRoot>
                    </div>
                    <div v-if="adhdMode" class="sort__row">
                        <p class="sort__label">{{ t('inbox.sort.estimate') }}</p>
                        <DurationChips :model-value="estimateShown" :label="t('inbox.sort.estimate')" :disabled="busy" @update:model-value="estimate" />
                    </div>
                </div>
                <div class="sort__when-head">
                    <h3 class="sort__heading">{{ t('inbox.sort.when') }}</h3>
                    <p class="sort__hint">{{ t('inbox.sort.whenHint') }}</p>
                </div>
                <div class="sort__grid">
                    <button v-for="[when, key, day] in days" :key="when" type="button" class="sort__option" :aria-disabled="busy || undefined" @click.capture="ignoreWhenUnavailable" @click="plan(when)">
                        <span class="sort__option-title">{{ t(`inbox.sort.${key}`) }}</span>
                        <span class="sort__option-hint">{{ dates.short(day) }}</span>
                    </button>
                    <button type="button" class="sort__option" :aria-disabled="busy || undefined" @click.capture="ignoreWhenUnavailable" @click="someday">
                        <span class="sort__option-title">{{ t('inbox.sort.someday') }}</span>
                        <span class="sort__option-hint">{{ t('inbox.sort.somedayHint') }}</span>
                    </button>
                </div>
                <button type="button" class="sort__option sort__option--danger sort__delete" :aria-disabled="busy || undefined" @click.capture="ignoreWhenUnavailable" @click="remove">
                    <span class="sort__option-title">{{ t('inbox.sort.delete') }}</span>
                </button>
            </template>
        </template>
    </div>
</template>

<style scoped>
.sort__back.button { min-height: 2.75rem; }
.sort__end { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--space-2); margin-top: var(--space-3); }
.sort__progress { display: flex; flex-direction: column; gap: var(--space-2); max-width: 40rem; color: var(--color-muted); }
.sort__bar { height: 0.375rem; border-radius: var(--radius-pill); background: var(--color-border); }
.sort__bar span { display: block; height: 100%; border-radius: inherit; background: var(--color-accent); }
.sort__card { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-2); max-width: 40rem; padding: var(--space-5); border: var(--border-width) solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); }
.sort__title { font-family: var(--font-display); font-weight: var(--font-display-weight); font-size: 1.75rem; overflow-wrap: anywhere; outline: none; }
.sort__meta { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-3); color: var(--color-muted); font-size: var(--font-size-sm); }
.sort__notes { display: -webkit-box; overflow: hidden; color: var(--color-muted); overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.sort__heading { font-size: 1.25rem; }
.sort__grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-2); max-width: 40rem; }
.sort__option { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: var(--space-1); width: 100%; min-height: 3.5rem; padding: var(--space-3) var(--space-4); border: var(--border-width) solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); font: inherit; text-align: left; cursor: pointer; transition: transform 120ms ease-out; }
.sort__option:active:not([aria-disabled="true"]) { transform: scale(0.97); }
.sort__option:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.sort__option[aria-disabled="true"] { cursor: default; }
.sort__option-title { color: var(--color-ink); font-weight: 600; }
.sort__option-hint { color: var(--color-muted); font-size: var(--font-size-sm); overflow-wrap: anywhere; }
.sort__option--danger { border-color: transparent; background: none; }
.sort__option--danger .sort__option-title { color: var(--color-danger); }
.sort__more { display: flex; flex-direction: column; gap: var(--space-4); max-width: 40rem; }
.sort__when-head { display: flex; flex-direction: column; gap: var(--space-1); max-width: 40rem; margin-top: calc(var(--space-6) - var(--space-5)); }
.sort__more-head { display: flex; flex-direction: column; gap: var(--space-1); }
.sort__heading--muted { color: var(--color-muted); }
.sort__hint { color: var(--color-muted); font-size: var(--font-size-sm); }
.sort__row { display: grid; gap: var(--space-2); }
.sort__label { color: var(--color-ink); font-weight: 600; font-size: var(--font-size-sm); }
.sort__chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.sort__chip { display: inline-flex; align-items: center; gap: var(--space-2); max-width: 16rem; }
.sort__chip:disabled { cursor: default; }
.sort__chip--dot::before { content: ""; flex: none; width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--dot); }
.sort__chip-name { overflow: hidden; min-width: 0; text-overflow: ellipsis; white-space: nowrap; }
.sort__delete { align-self: flex-start; width: auto; }

@media (min-width: 40rem) {
    .sort__grid { grid-template-columns: repeat(4, 1fr); }
    .sort__row { grid-template-columns: 9rem 1fr; align-items: start; }
    .sort__label { display: flex; align-items: center; min-height: 2.75rem; }
}

@media (hover: hover) {
    .sort__option:hover:not([aria-disabled="true"]) { background: var(--color-hover); }
}

@media (prefers-reduced-motion: no-preference) {
    .sort__card { animation: sort-in 160ms ease-out; }
}

@media (prefers-reduced-motion: reduce) {
    .sort__option { transition: none; }
    .sort__option:active:not([aria-disabled="true"]) { transform: none; }
}

@keyframes sort-in { from { opacity: 0; transform: translateY(0.5rem); } }
</style>
