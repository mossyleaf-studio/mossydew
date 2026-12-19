<script setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useApi } from '../../composables/useApi.js';
import { useProjects } from '../../composables/useProjects.js';
import { useTaskActions } from '../../composables/useTaskActions.js';
import { useTaskDrag } from '../../composables/useTaskDrag.js';
import { movePayload } from '../../tasks/bulk.js';
import { accepts, projectZones, quadrantZones, unchanged } from '../../tasks/dropZones.js';

const { t } = useI18n();
const api = useApi();
const actions = useTaskActions();
const drag = useTaskDrag();
const { projects, byId } = useProjects();

const over = ref(null);
const zones = computed(() => [
    { id: 'quadrants', label: t('tasks.dropZones.quadrants'), items: quadrantZones },
    { id: 'projects', label: t('tasks.dropZones.projects'), items: projectZones(projects.value) },
]);

const keyOf = (zone) => `${zone.kind}:${zone.value ?? ''}`;
const available = (zone) => drag.state.task !== null && accepts(drag.state.task, zone);

function name(zone) {
    if (zone.kind === 'quadrant') return zone.value ? t(`matrix.quadrants.${zone.value}.name`) : t('tasks.dropZones.noQuadrant');
    return zone.value ? byId.value.get(zone.value).name : t('tasks.dropZones.noProject');
}

function notch(zone) {
    if (zone.kind === 'quadrant') return zone.value ?? 'unsorted';
    return zone.value ? 'project' : 'unsorted';
}

const style = (zone) => (zone.kind === 'project' && zone.value ? { '--notch': `var(--project-${byId.value.get(zone.value).color})` } : undefined);

function onDragOver(event, zone) {
    if (!available(zone)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    over.value = keyOf(zone);
}

function onDragLeave(event, zone) {
    if (!event.currentTarget.contains(event.relatedTarget) && over.value === keyOf(zone)) over.value = null;
}

async function onDrop(event, zone) {
    over.value = null;
    const task = drag.state.task;
    if (!available(zone)) return;
    event.preventDefault();
    drag.state.zoned = true;
    drag.end();
    if (unchanged(task, zone)) return;
    const done = zone.kind === 'quadrant' ? await actions.classify(task, zone.value) : await actions.edit(task, movePayload(task, zone.value));
    if (done === null) api.refreshAll();
}
</script>

<template>
    <aside class="drop-zones" :aria-label="t('tasks.dropZones.label')">
        <ul v-for="group in zones" :key="group.id" class="drop-zones__list" :aria-label="group.label">
            <li
                v-for="zone in group.items"
                :key="keyOf(zone)"
                :class="['drop-zone', `drop-zone--${notch(zone)}`, { 'drop-zone--available': available(zone), 'drop-zone--drop': over === keyOf(zone) }]"
                :style="style(zone)"
                :data-zone="keyOf(zone)"
                @dragover="onDragOver($event, zone)"
                @dragleave="onDragLeave($event, zone)"
                @drop="onDrop($event, zone)"
            >
                <span class="drop-zone__name">{{ name(zone) }}</span>
            </li>
        </ul>
    </aside>
</template>

<style scoped>
.drop-zones { display: flex; flex-direction: column; gap: var(--space-5); min-width: 0; }
.drop-zones__list { display: flex; flex-direction: column; gap: var(--space-2); margin: 0; padding: 0; list-style: none; }

.drop-zone {
    --notch: var(--quadrant-unsorted);
    position: relative;
    display: flex;
    align-items: center;
    min-width: 0;
    min-height: 3.25rem;
    padding: var(--space-2) var(--space-3) var(--space-2) var(--space-4);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius);
    background: var(--color-surface);
    transition: background var(--transition), border-color var(--transition);
}

.drop-zone::before { content: ""; position: absolute; inset: calc(-1 * var(--border-width)); border-radius: var(--radius); background: linear-gradient(to right, var(--notch) 0.3125rem, transparent 0); pointer-events: none; }
.drop-zone--unsorted::before { top: 0.625rem; right: auto; bottom: 0.625rem; width: 0.1875rem; border-radius: 0 0.125rem 0.125rem 0; background: var(--notch); }
.drop-zone--do_first { --notch: var(--quadrant-do-first); }
.drop-zone--schedule { --notch: var(--quadrant-schedule); }
.drop-zone--delegate { --notch: var(--quadrant-delegate); }
.drop-zone--eliminate { --notch: var(--quadrant-eliminate); }

.drop-zone__name { min-width: 0; overflow: hidden; color: var(--color-ink); font-size: var(--font-size); text-overflow: ellipsis; white-space: nowrap; }

.drop-zone--available { border-color: var(--color-border-strong); border-style: dashed; }
.drop-zone--drop { border-style: solid; border-color: var(--color-accent); background: var(--color-accent-soft); box-shadow: var(--focus-ring); }
</style>
