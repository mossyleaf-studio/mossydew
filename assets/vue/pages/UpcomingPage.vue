<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ChevronLeft, ChevronRight } from '../icons.js';
import { VueDraggable } from 'vue-draggable-plus';
import { useI18n } from 'vue-i18n';
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import IconButton from '../components/ui/IconButton.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import TaskRow from '../components/tasks/TaskRow.vue';
import { useApi } from '../composables/useApi.js';
import { useDates } from '../composables/useDates.js';
import { useSelection } from '../composables/useSelection.js';
import { useTaskActions } from '../composables/useTaskActions.js';
import { useTaskDrag } from '../composables/useTaskDrag.js';
import { useZoneDrop } from '../composables/useZoneDrop.js';
import { sortTasks } from '../tasks/compareTasks.ts';
import { addDays, FIRST_DAY, LAST_DAY } from '../tasks/days.ts';
import { acceptsAny, zoneOfKey } from '../tasks/dropZones.ts';
import { tolerateTremor } from '../tasks/holdGesture.ts';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const api = useApi();
const dates = useDates();
const actions = useTaskActions();
const drag = useTaskDrag();
const dropOnZone = useZoneDrop();
const selection = useSelection();

const view = ref(null);
const columns = ref([]);
const refusal = ref(null);
const failure = ref(null);
const loading = ref(false);

const from = computed(() => (typeof route.query.from === 'string' && route.query.from) || null);

const isAllowedDay = (day) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= FIRST_DAY && day <= LAST_DAY;
const asked = computed(() => {
    if (!from.value) return view.value?.today;
    return isAllowedDay(from.value) ? from.value : view.value?.days[0];
});

const shown = computed(() => view.value && view.value.days[0] === (from.value ?? view.value.today));

const atFirstWeek = computed(() => !!refusal.value || !asked.value || addDays(asked.value, -7) < FIRST_DAY);
const atLastWeek = computed(() => !!refusal.value || !asked.value || addDays(asked.value, 7) > LAST_DAY);

function load() {
    const day = from.value;
    loading.value = true;
    api.load(day ? `/api/tasks/upcoming?from=${encodeURIComponent(day)}` : '/api/tasks/upcoming', view).catch((error) => {
        if (day !== from.value) return;
        if (error.status !== 422) {
            failure.value = error.message;
            return;
        }
        view.value = null;
        failure.value = null;
        refusal.value = error.message;
    }).finally(() => {
        if (day === from.value) loading.value = false;
    });
}

watch(from, () => {
    refusal.value = null;
    failure.value = null;
    load();
}, { immediate: true });

function build() {
    if (!view.value) return;
    columns.value = view.value.days.map((day) => ({ day, tasks: sortTasks(view.value.tasks.filter((task) => (task.plannedOn ?? task.dueOn) === day)) }));
}

watch(view, build, { immediate: true });

function shift(days) {
    const start = addDays(asked.value, days);
    router.replace({ query: start === view.value?.today ? {} : { from: start } });
}

const taskOf = (event) => view.value.tasks.find((candidate) => candidate.id === event.item.dataset.task);

function elementAt(point) {
    const spot = point?.changedTouches?.[0] ?? point?.touches?.[0] ?? point;
    return spot && spot.clientX !== undefined ? document.elementFromPoint(spot.clientX, spot.clientY) : null;
}

function track(point) {
    const key = elementAt(point)?.closest('[data-zone]')?.dataset.zone ?? null;
    drag.state.over = key && acceptsAny(drag.state.tasks, zoneOfKey(key)) ? key : null;
}

function dragged(event) {
    const task = taskOf(event);
    if (!task) return;
    drag.start(task, selection.has(task) ? selection.tasks.value : null);
    document.addEventListener('pointermove', track);
    document.addEventListener('touchmove', track);
}

const overZones = (event) => elementAt(event.originalEvent)?.closest('.drop-zones') ?? null;

function released(event) {
    document.removeEventListener('pointermove', track);
    document.removeEventListener('touchmove', track);
    const carried = { ...drag.state };
    const handled = drag.state.zoned;
    const section = overZones(event);
    const zone = section && elementAt(event.originalEvent).closest('[data-zone]');
    drag.end();
    const moved = taskOf(event);
    if (handled || section || (moved && selection.has(moved))) build();
    if (carried.task && !handled && zone) dropOnZone(carried, zoneOfKey(zone.dataset.zone));
}

function dropped(event, day) {
    const task = taskOf(event);
    if (task && !selection.has(task) && !drag.state.zoned && !overZones(event)) actions.plan(task, 'date', day);
}

function heading(day) {
    const relative = dates.relative(day);
    return relative === 'today' || relative === 'tomorrow' ? t(`tasks.days.${relative}`) : dates.weekday(day);
}
</script>

<template>
    <div class="page">
        <PageHeader :title="t('upcoming.title')" :subtitle="t('upcoming.subtitle')">
            <IconButton :icon="ChevronLeft" :label="t('upcoming.previous')" :disabled="atFirstWeek" @click="shift(-7)" />
            <span class="upcoming__this-week">
                <BaseButton variant="ghost" class="upcoming__this-week-room" tabindex="-1" aria-hidden="true">{{ t('upcoming.thisWeek') }}</BaseButton>
                <BaseButton v-if="from && !refusal" variant="ghost" @click="router.replace({ query: {} })">{{ t('upcoming.thisWeek') }}</BaseButton>
            </span>
            <IconButton :icon="ChevronRight" :label="t('upcoming.next')" :disabled="atLastWeek" @click="shift(7)" />
        </PageHeader>
        <EmptyState v-if="refusal" :title="t('upcoming.unavailable')" :hint="refusal">
            <BaseButton @click="router.replace({ query: {} })">{{ t('upcoming.thisWeek') }}</BaseButton>
        </EmptyState>
        <div v-else-if="shown" class="upcoming">
            <section v-for="column in columns" :key="column.day" :class="['upcoming__day', { 'upcoming__day--today': column.day === view.today }]">
                <header class="upcoming__header">
                    <h2 class="upcoming__weekday">{{ heading(column.day) }}</h2>
                    <span class="upcoming__date">{{ dates.short(column.day) }}</span>
                </header>
                <div class="upcoming__body">
                <VueDraggable
                    :ref="tolerateTremor"
                    v-model="column.tasks"
                    tag="ul"
                    class="upcoming__tasks"
                    group="upcoming"
                    :animation="160"
                    :delay="180"
                    :delay-on-touch-only="true"
                    filter=".task-row--pinned"
                    :prevent-on-filter="false"
                    ghost-class="upcoming__ghost"
                    @start="dragged"
                    @end="released"
                    @add="(event) => dropped(event, column.day)"
                >
                    <TaskRow v-for="task in column.tasks" :key="task.id" :task="task" :show-planned="false" />
                </VueDraggable>
                <p v-if="!column.tasks.length" class="upcoming__free">{{ t('upcoming.free') }}</p>
                </div>
            </section>
        </div>
        <div v-else-if="failure" role="alert">
            <EmptyState :title="t('upcoming.failed')" :hint="failure">
                <BaseButton :loading="loading" @click="load">{{ t('upcoming.retry') }}</BaseButton>
            </EmptyState>
        </div>
    </div>
</template>

<style scoped>
:deep(.page-header__text) { flex: 1; min-width: 12rem; }
.upcoming__this-week { display: grid; }
.upcoming__this-week > .button { grid-area: 1 / 1; }
.upcoming__this-week-room { visibility: hidden; }
.upcoming { display: flex; flex-direction: column; gap: var(--space-2); }
.upcoming__day { display: grid; grid-template-columns: 9rem minmax(0, 1fr); align-items: start; gap: var(--space-4); padding: var(--space-3); border-radius: var(--radius); }
.upcoming__day--today { background: var(--color-accent-soft); box-shadow: inset 0.125rem 0 0 var(--color-accent); }
.upcoming__header { display: flex; flex-direction: column; padding-top: var(--space-2); }
.upcoming__weekday { color: var(--color-ink); font-family: var(--font-display); font-size: 1.25rem; font-weight: var(--font-display-weight); text-transform: capitalize; }
.upcoming__day--today .upcoming__weekday { color: var(--color-accent-strong); }
.upcoming__date { color: var(--color-subtle); font-size: var(--font-size-sm); }
.upcoming__body { position: relative; min-width: 0; }
.upcoming__tasks { display: flex; flex-direction: column; gap: var(--space-2); min-height: 3.5rem; margin: 0; padding: 0; list-style: none; border-radius: var(--radius); }
.upcoming__free { position: absolute; inset: 0; display: flex; align-items: center; padding-left: var(--space-4); border: 0.0625rem dashed var(--color-border-strong); border-radius: var(--radius); color: var(--color-subtle); font-size: var(--font-size-sm); pointer-events: none; }
:deep(.upcoming__ghost) { opacity: 0.4; }

@media (max-width: 48rem) {
    :deep(.page-header__text) { flex-basis: 100%; }
}

@media (max-width: 40rem) {
    .upcoming__day { grid-template-columns: 1fr; gap: var(--space-2); padding-inline: 0; }
    .upcoming__day--today { padding-inline: var(--space-3); }
    .upcoming__header { flex-direction: row; align-items: baseline; gap: var(--space-2); padding-top: 0; }
}
</style>
