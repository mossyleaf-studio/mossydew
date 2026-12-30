<script setup lang="ts">
import type { QuickActions, Task } from '../../tasks/task.ts';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import { AlignLeft, Check, ChevronRight, Clock, CornerDownRight, ListChecks, Repeat, Sun, Sunrise, Target } from '../../icons.ts';
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import IconButton from '../ui/IconButton.vue';
import DropCheck from './DropCheck.vue';
import PlanMenu from './PlanMenu.vue';
import QuadrantTag from './QuadrantTag.vue';
import TaskMenu from './TaskMenu.vue';
import { adhdMode } from '../../composables/useAdhdMode.ts';
import { useCollapsed } from '../../composables/useCollapsed.ts';
import { useDates } from '../../composables/useDates.ts';
import { useDueLabel } from '../../composables/useDueLabel.ts';
import { useHoldToSelect } from '../../composables/useHoldToSelect.ts';
import { useProjects } from '../../composables/useProjects.ts';
import { useSelection } from '../../composables/useSelection.ts';
import { useSubtaskComposer } from '../../composables/useSubtaskComposer.ts';
import { settling, useTaskActions } from '../../composables/useTaskActions.ts';
import { useTaskDrag } from '../../composables/useTaskDrag.ts';
import { useTaskEditor } from '../../composables/useTaskEditor.ts';
import { useToast } from '../../composables/useToast.ts';
import { isOverdue, isPlannedFor } from '../../tasks/days.ts';
import { durationLabel } from '../../tasks/estimates.ts';
import { recurrenceLabel } from '../../tasks/recurrence.ts';
import { canNest, hasOpenSubtasks } from '../../tasks/subtasks.ts';
import { progressChoice } from '../../i18n/progressChoice.ts';

const props = withDefaults(defineProps<{
    task: Task;
    showProject?: boolean;
    showPlanned?: boolean;
    compact?: boolean;
    nested?: boolean;
    nestable?: boolean;
    collapsible?: boolean;
    dense?: boolean;
    expanded?: boolean | null | undefined;
    nextDue?: string | null;
    quick?: QuickActions | null;
}>(), { showProject: true, showPlanned: true, expanded: null, nextDue: null, quick: null });

const emit = defineEmits<{ fold: [open: boolean] }>();

const { t } = useI18n();
const dates = useDates();
const { dayLabel, dueLabel: labelForDue } = useDueLabel();
const { byId } = useProjects();
const actions = useTaskActions();
const editor = useTaskEditor();
const composer = useSubtaskComposer();
const drag = useTaskDrag();
const toast = useToast();
const selection = useSelection();
const collapse = useCollapsed();
const controlled = computed(() => props.expanded !== null);
const foldable = computed(() => props.collapsible || controlled.value);
const unfolded = computed(() => (controlled.value ? props.expanded === true : !collapse.isCollapsed(props.task)));
const planOpen = ref(false);
const dropping = ref(false);

const done = computed(() => props.task.done || settling.has(props.task.id));
const project = computed(() => (props.task.projectId ? byId.value.get(props.task.projectId) : null));
const inToday = computed(() => isPlannedFor(props.task, dates.today.value));
const due = computed(() => props.task.dueOn ?? props.nextDue);
const overdue = computed(() => isOverdue({ done: done.value, dueOn: due.value }, dates.today.value));
const calm = computed(() => adhdMode.value && overdue.value);

const plannedLabel = computed(() => {
    if (!props.showPlanned || !props.task.plannedOn || done.value) return null;
    return dayLabel(props.task.plannedOn);
});

const locked = computed(() => hasOpenSubtasks(props.task));
const selected = computed(() => selection.has(props.task));
const selectMode = computed(() => (selection.active.value || (adhdMode.value && selection.selecting.value)) && !done.value);
const postponing = ref(false);

async function postpone() {
    postponing.value = true;
    await props.quick?.postpone(props.task);
    postponing.value = false;
}

function select() {
    if (!done.value) selection.toggle(props.task);
}

const line = useTemplateRef<HTMLElement>('line');

async function selectFromMenu() {
    select();
    await nextTick();
    const selector = line.value?.querySelector<HTMLElement>('.task-row__selector');
    if (!selector) return;
    selector.focus();
    requestAnimationFrame(() => requestAnimationFrame(() => line.value?.scrollIntoView({ block: 'nearest' })));
}

const menu = useTemplateRef('menu');
const hasMenu = computed(() => !done.value && !selectMode.value);

function onContextMenu(event: MouseEvent) {
    if (!hold.menu(event) || !hasMenu.value) return;
    event.preventDefault();
    menu.value?.openAt(event.clientX, event.clientY);
}

const hold = useHoldToSelect(() => done.value, select);
const { held } = hold;

function onClick(event: MouseEvent) {
    const target = event.target as Element;
    if (target.closest('.task-row') !== event.currentTarget) return;
    const onTitle = target.closest('.task-row__title') !== null;
    if (!onTitle && target.closest('button, a, input')) return;
    const selecting = event.metaKey || event.ctrlKey || event.shiftKey || selection.count.value > 0 || selectMode.value;
    if (selecting && !done.value) {
        if (event.shiftKey) selection.extend(props.task);
        else select();
    } else if (onTitle) {
        editor.edit(props.task);
    }
}

const current = () => props.task;
onMounted(() => selection.show(props.task.id, current));
onBeforeUnmount(() => selection.hide(props.task.id, current));
const parentLabel = computed(() => (props.nested ? null : props.task.parentTitle));
const checkLabel = computed(() => {
    if (locked.value) return t('tasks.subtasks.locked', { title: props.task.title });
    return t(done.value ? 'tasks.reopen' : 'tasks.complete', { title: props.task.title });
});

const repeatLabel = computed(() => recurrenceLabel(props.task.recurrence, t));
const estimateLabel = computed(() => (adhdMode.value && !props.task.done && props.task.estimateMinutes ? durationLabel(props.task.estimateMinutes, t) : null));

const showQuadrant = computed(() => !props.compact && !done.value && props.task.quadrant !== null);

const dueLabel = computed(() => (due.value ? labelForDue(due.value, calm.value) : null));

function fold(open: boolean) {
    if (controlled.value) emit('fold', open);
    else collapse.toggle(props.task, !open);
}

function toggle() {
    if (locked.value) return null;
    return done.value ? actions.reopen(props.task) : actions.complete(props.task, { inPlace: true });
}

function addSubtask() {
    if (props.task.parentId) return;
    if (props.nestable) composer.open(props.task);
    else editor.edit(props.task);
}

async function promote() {
    if (await actions.promote(props.task)) toast.success(t('tasks.subtasks.promoted', { title: props.task.title }));
}

const draggable = computed(() => props.nestable && !done.value && (selection.count.value ? selected.value : !selectMode.value));
const dragged = computed(() => drag.state.tasks.some((each) => each.id === props.task.id));

function onDragStart(event: DragEvent) {
    hold.lifted();
    if (!draggable.value) return;
    drag.start(props.task, selected.value ? selection.tasks.value : null);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer?.setData('text/plain', props.task.title);
}

function onDragEnd(event: DragEvent) {
    hold.drop(event);
    drag.end();
}

function onDragOver(event: DragEvent) {
    if (!props.nestable || drag.state.selection || !canNest(drag.state.task, props.task)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    dropping.value = true;
}

function onDragLeave(event: DragEvent) {
    if (!(event.currentTarget as Element).contains(event.relatedTarget as Node | null)) dropping.value = false;
}

async function onDrop(event: DragEvent) {
    dropping.value = false;
    const task = drag.state.task;
    if (!task || !props.nestable || drag.state.selection || !canNest(task, props.task)) return;
    event.preventDefault();
    drag.end();
    if (await actions.nest(task, props.task)) toast.success(t('tasks.subtasks.nested', { title: task.title, parent: props.task.title }));
}

function plan(when: string, date: string | null = null) {
    actions.plan(props.task, when, date);
}

function selectKey(event: KeyboardEvent) {
    if (![' ', 'Enter', 'x'].includes(event.key)) return;
    event.preventDefault();
    select();
}

function onKeydown(event: KeyboardEvent) {
    hold.key();
    const menuKey = event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10');
    if (menuKey && event.target === event.currentTarget && hasMenu.value) {
        event.preventDefault();
        const box = (event.currentTarget as Element).getBoundingClientRect();
        menu.value?.openAt(box.left, box.bottom);
        return;
    }
    if (event.target !== event.currentTarget || event.metaKey || event.ctrlKey || event.altKey) return;
    if (selectMode.value) return selectKey(event);
    const shortcuts: Record<string, () => unknown> = {
        t: () => plan('today'),
        m: () => plan('tomorrow'),
        n: () => plan('next_week'),
        d: () => { planOpen.value = true; },
        e: () => editor.edit(props.task),
        s: () => addSubtask(),
        x: () => select(),
        ...(foldable.value ? { ArrowLeft: () => fold(false), ArrowRight: () => fold(true) } : {}),
        Enter: () => editor.edit(props.task),
        ' ': () => toggle(),
    };
    const shortcut = shortcuts[event.key];
    if (shortcut) {
        event.preventDefault();
        shortcut();
    }
}
</script>

<template>
    <li
        ref="line"
        :class="['task-row', `task-row--${task.quadrant ?? 'unsorted'}`, { 'task-row--done': done, 'task-row--compact': compact, 'task-row--nested': nested, 'task-row--dense': dense, 'task-row--drop': dropping, 'task-row--dragged': dragged, 'task-row--selected': selected, 'task-row--held': held, 'task-row--pinned': selection.count.value > 0 && !selected, 'task-row--selectable': (selection.count.value > 0 || selectMode) && !done }]"
        tabindex="0"
        :draggable="draggable ? 'true' : undefined"
        @dragstart="onDragStart"
        @dragend="onDragEnd"
        @drag="hold.move"
        @pointerdown="hold.press"
        @pointermove="hold.move"
        @pointerup="hold.release"
        @pointercancel="hold.cancel"
        @contextmenu="onContextMenu"
        @click.capture="hold.click"
        @dragover="onDragOver"
        @dragleave="onDragLeave"
        @drop="onDrop"
        :data-task="task.id"
        @keydown="onKeydown"
        @click="onClick"
    >
        <button v-if="selectMode" type="button" role="checkbox" class="task-row__selector" :aria-checked="selected" :aria-label="t('tasks.bulk.selectLabel', { title: task.title })" @click="select"><span class="task-row__box"><Check v-if="selected" size="0.875rem" :stroke-width="3" aria-hidden="true" /></span></button>
        <DropCheck v-else :done="done" :disabled="locked" :label="checkLabel" @toggle="toggle" />
        <div class="task-row__main">
            <button type="button" class="task-row__title" :title="dense ? task.title : undefined">{{ task.title }}</button>
            <p v-if="showQuadrant || parentLabel || (showProject && project) || task.subtaskCount || plannedLabel || dueLabel || repeatLabel || estimateLabel || task.notes" class="task-row__meta">
                <QuadrantTag v-if="showQuadrant && task.quadrant" :quadrant="task.quadrant" />
                <span v-if="parentLabel" class="task-row__parent"><CornerDownRight size="0.875rem" aria-hidden="true" />{{ t('tasks.subtasks.of', { title: parentLabel }) }}</span>
                <span v-if="showProject && project" class="task-row__project" :style="{ '--project': `var(--project-${project.color})` }"><span class="task-row__project-name" :title="project.name">{{ project.name }}</span></span>
                <span v-if="plannedLabel" class="task-row__planned">{{ plannedLabel }}</span>
                <span v-if="dueLabel" :class="['task-row__due', { 'task-row__due--overdue': overdue && !adhdMode }]">{{ dueLabel }}</span>
                <span v-if="repeatLabel" class="task-row__repeat"><Repeat size="0.875rem" aria-hidden="true" />{{ repeatLabel }}</span>
                <span v-if="estimateLabel" class="task-row__estimate" role="img" :aria-label="t('tasks.estimate.takes', { duration: estimateLabel })"><Clock size="0.875rem" aria-hidden="true" /><span aria-hidden="true">{{ estimateLabel }}</span></span>
                <AlignLeft v-if="task.notes" size="0.875rem" class="task-row__notes" :aria-label="t('tasks.hasNotes')" role="img" />
                <button v-if="task.subtaskCount && foldable" type="button" :class="['task-row__folder', { 'task-row__folder--open': unfolded }]" :aria-expanded="unfolded" :aria-label="t(unfolded ? 'tasks.subtasks.hide' : 'tasks.subtasks.show', { title: task.title, done: task.subtasksDone, total: task.subtaskCount })" @click="fold(!unfolded)">
                    <ListChecks size="0.875rem" aria-hidden="true" /><span>{{ task.subtasksDone }}/{{ task.subtaskCount }}</span><ChevronRight size="0.75rem" class="task-row__folder-chevron" aria-hidden="true" />
                </button>
                <span v-else-if="task.subtaskCount" class="task-row__folder" role="img" :aria-label="t('tasks.subtasks.progress', { done: task.subtasksDone, total: task.subtaskCount }, progressChoice(task.subtasksDone, task.subtaskCount))">
                    <ListChecks size="0.875rem" aria-hidden="true" /><span aria-hidden="true">{{ task.subtasksDone }}/{{ task.subtaskCount }}</span>
                </span>
            </p>
        </div>
        <div v-if="!done" :class="['task-row__actions', { 'task-row__actions--reserved': selectMode }]">
            <template v-if="quick">
                <BaseButton v-if="quick.pickable(task)" variant="ghost" class="task-row__quick" :aria-label="t('today.next.pickLabel', { title: task.title })" :title="t('today.next.pick')" @click="quick.pick(task)"><Target size="1.125rem" aria-hidden="true" /></BaseButton>
                <BaseButton variant="ghost" class="task-row__quick" :loading="postponing" :aria-label="t('today.budget.moveLabel', { title: task.title })" :title="t('tasks.plan.tomorrow')" @click="postpone"><Sunrise size="1.125rem" aria-hidden="true" /></BaseButton>
            </template>
            <IconButton
                :icon="Sun"
                :label="inToday ? t('tasks.removeFromToday') : t('tasks.addToToday')"
                :pressed="inToday"
                class="task-row__sun"
                @click="plan(inToday ? 'none' : 'today')"
            />
            <PlanMenu v-model:open="planOpen" :task="task" @plan="plan" />
            <TaskMenu ref="menu" :task="task" :selected="selected" @edit="editor.edit(task)" @classify="(quadrant) => actions.classify(task, quadrant)" @add-subtask="addSubtask" @promote="promote" @select="selectFromMenu" />
        </div>
    </li>
</template>

<style scoped>
.task-row {
    --notch: var(--quadrant-unsorted);
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 var(--space-3);
    min-height: 3.25rem;
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    outline: none;
    transition: background var(--transition), opacity var(--transition), transform var(--transition), box-shadow var(--transition);
}

.task-row::before { content: ""; position: absolute; inset: calc(-1 * var(--border-width)); border-radius: var(--radius); background: linear-gradient(to right, var(--notch) 0.3125rem, transparent 0); pointer-events: none; }
.task-row--unsorted::before { top: 0.625rem; right: auto; bottom: 0.625rem; width: 0.1875rem; border-radius: 0 0.125rem 0.125rem 0; background: var(--notch); }
.task-row:hover, .task-row:focus-within { border-color: var(--color-border-strong); }
.task-row:focus-visible { box-shadow: var(--focus-ring); }

.task-row--do_first { --notch: var(--quadrant-do-first); }
.task-row--schedule { --notch: var(--quadrant-schedule); }
.task-row--delegate { --notch: var(--quadrant-delegate); }
.task-row--eliminate { --notch: var(--quadrant-eliminate); }
.task-row:not(.task-row--unsorted) { --drop-check-ring: color-mix(in oklch, var(--notch) 70%, var(--color-border-strong)); }

.task-row__main { display: flex; flex: 1 1 9rem; flex-direction: column; min-width: 0; }
.task-row__title { min-height: 1.5rem; padding: 0; border: none; background: none; color: var(--color-ink); font-size: var(--font-size); text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.task-row__title:hover { color: var(--color-accent-strong); }
.task-row__meta { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1) var(--space-3); color: var(--color-muted); font-size: var(--font-size-sm); }
.task-row__project { display: inline-flex; align-items: center; gap: var(--space-1); min-width: 0; }
.task-row__project-name { min-width: 0; overflow-wrap: anywhere; }
.task-row__project::before { content: ""; flex-shrink: 0; width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--project); }
.task-row__due--overdue { color: var(--color-danger); font-weight: 600; }
.task-row__repeat, .task-row__parent, .task-row__estimate { display: inline-flex; align-items: center; gap: var(--space-1); }
.task-row__parent { min-width: 0; overflow-wrap: anywhere; }
.task-row__meta :deep(svg) { flex-shrink: 0; }
.task-row__notes { color: var(--color-subtle); }
.task-row__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; flex-shrink: 0; max-width: 100%; margin-left: auto; }
.task-row__actions--reserved { visibility: hidden; }
@media (min-width: 30.0625rem) {
    html[data-adhd="on"] .task-row__actions--reserved { display: none; }
}
.task-row__sun[aria-pressed="true"] { color: var(--color-warning); }

.task-row--done { border-color: transparent; background: transparent; }
.task-row--done::before { opacity: 0.3; }
.task-row--done .task-row__title { color: var(--color-subtle); text-decoration: line-through; text-decoration-color: var(--color-border-strong); }

.task-row--nested { min-height: 2.75rem; }
.task-row[draggable="true"] { cursor: grab; }
.task-row--dragged { opacity: 0.45; }
.task-row--selectable { cursor: pointer; }
.task-row--selected { border-color: var(--color-accent); background: var(--color-accent-soft); }
.task-row--drop { border-color: var(--color-accent); background: var(--color-accent-soft); box-shadow: var(--focus-ring); }

.task-row__selector { display: grid; place-items: center; flex-shrink: 0; width: 2.75rem; height: 2.75rem; margin: -0.5625rem; padding: 0; border: none; border-radius: var(--radius); background: none; cursor: pointer; }
.task-row__box { display: grid; place-items: center; width: 1.375rem; height: 1.375rem; border: 0.09375rem solid var(--color-border-strong); border-radius: var(--radius-sm); background: var(--color-surface); color: var(--color-on-accent); }
.task-row__selector[aria-checked="true"] .task-row__box { border-color: var(--color-accent); background: var(--color-accent); }
html[data-adhd="on"] .task-row__selector { margin: 0; }

.task-row--held { z-index: 1; box-shadow: var(--shadow); transform: scale(1.02); }

.task-row--compact { min-height: 3rem; column-gap: var(--space-2); padding-left: var(--space-3); cursor: grab; }
.task-row--compact .task-row__title { font-size: var(--font-size-md); }

.task-row__folder { display: inline-flex; flex-shrink: 0; align-items: center; gap: var(--space-1); min-height: 1.75rem; padding: 0.125rem var(--space-2); border: var(--border-width) solid var(--color-border-strong); border-radius: var(--radius-pill); background: none; color: var(--color-text); font-size: var(--font-size-sm); font-weight: 600; font-variant-numeric: tabular-nums; }
button.task-row__folder { cursor: pointer; }
button.task-row__folder:hover { background: var(--color-hover); }
.task-row__folder:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.task-row__folder--open { border-color: var(--color-accent); background: var(--color-accent-soft); }
.task-row__folder :deep(svg) { color: var(--color-muted); }
.task-row__folder-chevron { transition: transform var(--transition); }
.task-row__folder--open .task-row__folder-chevron { transform: rotate(90deg); }

.task-row--dense { min-height: 2.75rem; row-gap: var(--space-1); padding-block: var(--space-1); border-radius: var(--radius-inner); }
.task-row--dense::before { border-radius: var(--radius-inner); }
.task-row--dense .task-row__main { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 0 var(--space-3); }
.task-row--dense .task-row__title { flex: 1 1 9rem; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; overflow-wrap: normal; }
.task-row--dense .task-row__meta { min-width: 0; max-width: 100%; }
.task-row--dense .task-row__project-name { overflow: hidden; max-width: 8rem; text-overflow: ellipsis; white-space: nowrap; }
.task-row--dense .task-row__actions { margin-block: calc(-1 * var(--space-1)); }

@media (pointer: coarse) {
    .task-row { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
}

@media (prefers-reduced-motion: reduce) {
    .task-row { transition: background var(--transition), opacity var(--transition); }
}

@media (hover: hover) {
    html:not([data-adhd="on"]) .task-row--dense:not(:hover, :focus-within, :has([data-state="open"])) .task-row__actions > :deep(:not(.task-row__sun[aria-pressed="true"])) { opacity: 0; }
}

html[data-adhd="on"] .task-row { min-height: 3.75rem; }
html[data-adhd="on"] .task-row--nested, html[data-adhd="on"] .task-row--dense { min-height: 3.25rem; }
html[data-adhd="on"] .task-row :deep(.drop-check) { position: relative; width: 2.75rem; height: 2.75rem; padding: 0.375rem; border-width: 0; background-clip: content-box; }
html[data-adhd="on"] .task-row :deep(.drop-check::before) { content: ""; position: absolute; inset: 0.375rem; border: 0.09375rem solid; border-color: inherit; border-style: inherit; border-radius: 50%; pointer-events: none; }
html[data-adhd="on"] .task-row__actions :deep(.icon-button) { width: 2.75rem; height: 2.75rem; }
html[data-adhd="on"] .task-row__quick.button { flex-shrink: 0; min-width: 2.75rem; min-height: 2.75rem; padding-inline: var(--space-2); }
html[data-adhd="on"] .task-row__quick.button:active:not([aria-disabled="true"]) { color: var(--color-ink); }
html[data-adhd="on"] button.task-row__folder { justify-content: center; min-width: 2.75rem; min-height: 2.75rem; }
html[data-adhd="on"] .task-row--dense .task-row__main { flex-direction: column; flex-wrap: nowrap; align-items: stretch; gap: 0; }
html[data-adhd="on"] .task-row--dense .task-row__title { flex: none; }
html[data-adhd="on"] .task-row--dense .task-row__meta { flex-wrap: wrap; white-space: normal; }

@media (max-width: 30rem) {
    .task-row { gap: 0 var(--space-2); padding-left: var(--space-3); }
    .task-row .task-row__main { flex: 1 1 calc(100% - 4rem); }
    .task-row .task-row__actions { margin-block: 0; }
    .task-row--dense .task-row__title { display: -webkit-box; white-space: normal; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
}
</style>
