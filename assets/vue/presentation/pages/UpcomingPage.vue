<script setup lang="ts">
import SectionFailure from '../components/ui/SectionFailure.vue';
import { sectionLoads } from '../../application/useLoad.ts';
import { computed, ref, watch, reactive, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ChevronLeft, ChevronRight } from '../icons.ts';
import { VueDraggable } from 'vue-draggable-plus';
import { useI18n } from 'vue-i18n';
import type { SortableEvent } from 'sortablejs';
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import IconButton from '../components/ui/IconButton.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import TaskRow from '../components/tasks/TaskRow.vue';
import { ApiError, useApi } from '../../infrastructure/useApi.ts';
import { useDates } from '../../application/useDates.ts';
import { useSelection } from '../../application/useSelection.ts';
import { useTaskPlanning } from '../../application/useTaskPlanning.ts';
import { useTaskDrag } from '../../application/useTaskDrag.ts';
import { useZoneDrop } from '../../application/useZoneDrop.ts';
import { sortTasks } from '../../domain/tasks/compareTasks.ts';
import { addDays, FIRST_DAY, LAST_DAY } from '../../domain/tasks/days.ts';
import { acceptsAny, zoneOfKey } from '../../domain/tasks/dropZones.ts';
import { tolerateTremor } from '../composables/holdGesture.ts';
import type { Task } from '../../domain/tasks/task.ts';
import { describeError } from '../../application/describeError.ts';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const api = useApi();
const dates = useDates();
const planning = useTaskPlanning();
const drag = useTaskDrag();
const dropOnZone = useZoneDrop();
const selection = useSelection();

interface UpcomingView {
    today: string;
    days: string[];
    tasks: Task[];
}

interface Point {
    clientX?: number;
    clientY?: number;
    changedTouches?: TouchList;
    touches?: TouchList;
}

type DragEnd = SortableEvent & { originalEvent?: Point };

const view = ref<UpcomingView | null>(null);
const columns = ref<{ day: string; tasks: Task[] }[]>([]);
const refusal = ref<string | null>(null);
const failure = ref<string | null>(null);
const loading = ref(false);

const from = computed(() => (typeof route.query['from'] === 'string' && route.query['from']) || null);

const isAllowedDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= FIRST_DAY && day <= LAST_DAY;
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
        if (!(error instanceof ApiError && error.status === 422)) {
            failure.value = describeError(error);
            return;
        }
        view.value = null;
        failure.value = null;
        refusal.value = describeError(error);
    }).finally(() => {
        if (day === from.value) loading.value = false;
    });
}

const week = reactive({ failure, loading, retry: async () => load(), reset: () => {} });
sectionLoads.add(week);
onBeforeUnmount(() => sectionLoads.delete(week));

watch(from, () => {
    refusal.value = null;
    failure.value = null;
    load();
}, { immediate: true });

function build() {
    const loaded = view.value;
    if (!loaded) return;
    columns.value = loaded.days.map((day) => ({ day, tasks: sortTasks(loaded.tasks.filter((task) => (task.plannedOn ?? task.dueOn) === day)) }));
}

watch(view, build, { immediate: true });

function shift(days: number) {
    if (!asked.value) return;
    const start = addDays(asked.value, days);
    router.replace({ query: start === view.value?.today ? {} : { from: start } });
}

const taskOf = (event: SortableEvent) => view.value?.tasks.find((candidate) => candidate.id === event.item.dataset['task']);

function elementAt(point: Point | undefined) {
    const spot = point?.changedTouches?.[0] ?? point?.touches?.[0] ?? point;
    return spot?.clientX !== undefined && spot.clientY !== undefined ? document.elementFromPoint(spot.clientX, spot.clientY) : null;
}

function track(point: Point) {
    const key = elementAt(point)?.closest<HTMLElement>('[data-zone]')?.dataset['zone'] ?? null;
    drag.state.over = key && acceptsAny(drag.state.tasks, zoneOfKey(key)) ? key : null;
}

function dragged(event: SortableEvent) {
    const task = taskOf(event);
    if (!task) return;
    drag.start(task, selection.has(task) ? selection.tasks.value : null);
    document.addEventListener('pointermove', track);
    document.addEventListener('touchmove', track);
}

const overZones = (event: DragEnd) => elementAt(event.originalEvent)?.closest('.drop-zones') ?? null;

function released(event: DragEnd) {
    document.removeEventListener('pointermove', track);
    document.removeEventListener('touchmove', track);
    const carried = { ...drag.state };
    const handled = drag.state.zoned;
    const section = overZones(event);
    const zone = section && elementAt(event.originalEvent)?.closest<HTMLElement>('[data-zone]')?.dataset['zone'];
    drag.end();
    const moved = taskOf(event);
    if (handled || section || (moved && selection.has(moved))) build();
    if (carried.task && !handled && zone) dropOnZone({ ...carried, task: carried.task }, zoneOfKey(zone));
}

function dropped(event: DragEnd, day: string) {
    const task = taskOf(event);
    if (task && !selection.has(task) && !drag.state.zoned && !overZones(event)) planning.plan(task, 'date', day);
}

function heading(day: string) {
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
        <div v-else-if="view && shown" class="upcoming">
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
        <SectionFailure v-else-if="failure" :load="week" :title="t('upcoming.failed')" :retry-label="t('upcoming.retry')" />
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
