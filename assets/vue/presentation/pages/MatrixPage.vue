<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { VueDraggable } from 'vue-draggable-plus';
import { useI18n } from 'vue-i18n';
import type { SortableEvent } from 'sortablejs';
import ProjectFilter from '../components/matrix/ProjectFilter.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import TaskRow from '../components/tasks/TaskRow.vue';
import { useMatrix } from '../../application/useMatrix.ts';
import { useSelection } from '../../application/useSelection.ts';
import { tolerateTremor } from '../composables/holdGesture.ts';
import { formatSelection, parseSelection } from '../../domain/tasks/projectFilter.ts';
import { QUADRANTS } from '../../domain/tasks/quadrants.ts';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const selection = computed({
    get: () => parseSelection(route.query['projects']),
    set: (value: string[]) => router.replace({ query: { ...route.query, projects: formatSelection(value) } }),
});

const { tasks, zones, unsorted, arrange, unsort } = useMatrix(() => selection.value);

const movedTask = (event: SortableEvent) => event.item.dataset['task'];

const bulk = useSelection();
const draggable = computed(() => ({ group: 'matrix', animation: 160, delay: 180, delayOnTouchOnly: true, ghostClass: 'matrix__ghost', disabled: bulk.count.value > 0 }));
</script>

<template>
    <div class="page page--wide">
        <PageHeader :title="t('matrix.title')" :subtitle="t('matrix.subtitle')" />
        <ProjectFilter v-model="selection" />
        <div v-if="tasks" class="matrix">
            <p class="matrix__axis matrix__axis--top" aria-hidden="true"><span>{{ t('matrix.urgent') }}</span><span>{{ t('matrix.notUrgent') }}</span></p>
            <p class="matrix__axis matrix__axis--side" aria-hidden="true"><span>{{ t('matrix.important') }}</span><span>{{ t('matrix.notImportant') }}</span></p>
            <div class="matrix__board">
                <section v-for="quadrant in QUADRANTS" :key="quadrant.value" :class="['matrix__zone', `matrix__zone--${quadrant.value}`]">
                    <header class="matrix__header">
                        <h2 class="matrix__name">{{ t(`matrix.quadrants.${quadrant.value}.name`) }} <span class="matrix__count">{{ zones[quadrant.value].length }}</span></h2>
                        <p class="matrix__plain">{{ t(`matrix.quadrants.${quadrant.value}.plain`) }} · {{ t(`matrix.quadrants.${quadrant.value}.advice`) }}</p>
                    </header>
                    <VueDraggable :ref="tolerateTremor" v-model="zones[quadrant.value]" v-bind="draggable" tag="ul" class="matrix__tasks" @update="arrange(quadrant.value)" @add="(event) => arrange(quadrant.value, movedTask(event))">
                        <TaskRow v-for="task in zones[quadrant.value]" :key="task.id" :task="task" compact />
                    </VueDraggable>
                </section>
            </div>
            <section class="matrix__tray">
                <header class="matrix__header">
                    <h2>{{ t('matrix.unsorted') }} <span class="matrix__count">{{ unsorted.length }}</span></h2>
                    <p class="matrix__plain">{{ t('matrix.unsortedHint') }}</p>
                </header>
                <VueDraggable :ref="tolerateTremor" v-model="unsorted" v-bind="draggable" tag="ul" class="matrix__tasks matrix__tasks--tray" @add="(event) => unsort(movedTask(event))">
                    <TaskRow v-for="task in unsorted" :key="task.id" :task="task" compact />
                </VueDraggable>
            </section>
        </div>
    </div>
</template>

<style scoped>
.matrix { display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-areas: ". top" "side board" ". tray"; gap: var(--space-2) var(--space-3); }
.matrix__axis { display: flex; color: var(--color-subtle); font-size: var(--font-size-2xs); font-weight: 600; letter-spacing: var(--tracking-caps); text-transform: uppercase; }
.matrix__axis span { flex: 1; text-align: center; }
.matrix__axis--top { grid-area: top; }
.matrix__axis--side { grid-area: side; flex-direction: row-reverse; writing-mode: vertical-rl; transform: rotate(180deg); }
.matrix__axis--side span { display: flex; align-items: center; justify-content: center; }
.matrix__board { grid-area: board; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(0, 1fr)); gap: var(--space-3); height: max(30rem, calc(100dvh - 16rem)); }
.matrix__zone { --tone: var(--quadrant-unsorted); display: flex; flex-direction: column; gap: var(--space-3); min-height: 0; overflow: hidden; padding: var(--space-4) var(--space-3) var(--space-3) var(--space-4); border: var(--border-width) solid var(--color-border); border-top: 0.1875rem solid var(--tone); border-radius: var(--radius); background: color-mix(in oklch, var(--tone) 5%, var(--color-surface)); }
.matrix__zone--do_first { --tone: var(--quadrant-do-first); }
.matrix__zone--schedule { --tone: var(--quadrant-schedule); }
.matrix__zone--delegate { --tone: var(--quadrant-delegate); }
.matrix__zone--eliminate { --tone: var(--quadrant-eliminate); }
.matrix__name { color: var(--color-ink); font-family: var(--font-display); font-size: 1.375rem; font-weight: var(--font-display-weight); }
.matrix__count { color: var(--color-subtle); font-family: var(--font-body); font-size: var(--font-size-sm); font-variant-numeric: tabular-nums; }
.matrix__plain { color: var(--color-muted); font-size: var(--font-size-sm); }
.matrix__header { flex-shrink: 0; padding-right: var(--space-1); }
.matrix__tasks { display: flex; flex: 1; flex-direction: column; gap: var(--space-2); min-height: 4rem; margin: 0 0 0 -0.125rem; padding: var(--space-1); overflow-y: auto; overscroll-behavior: contain; list-style: none; }
.matrix__tasks :deep(.task-row) { flex-shrink: 0; }
.matrix__tray { grid-area: tray; display: flex; flex-direction: column; gap: var(--space-3); max-height: 24rem; margin-top: var(--space-3); padding: var(--space-4) var(--space-3) var(--space-3) var(--space-4); border: 0.0625rem dashed var(--color-border-strong); border-radius: var(--radius); }
.matrix__tasks--tray { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(20rem, 100%), 1fr)); grid-auto-rows: max-content; align-content: start; }
:deep(.matrix__ghost) { opacity: 0.4; }

@media (min-width: 48.0625rem) and (max-width: 52rem) {
    html:not([data-adhd="on"]) .matrix { column-gap: var(--space-1); }
    html:not([data-adhd="on"]) .matrix__zone { padding-inline: var(--space-2) var(--space-1); }
    html:not([data-adhd="on"]) .matrix__board :deep(.task-row) { column-gap: var(--space-1); padding-inline: var(--space-2) var(--space-1); }
}

@media (max-width: 48rem) {
    .matrix { grid-template-columns: minmax(0, 1fr); grid-template-areas: "board" "tray"; }
    .matrix__axis { display: none; }
    .matrix__board { grid-template-columns: 1fr; grid-template-rows: none; grid-auto-rows: 22rem; height: auto; }
}

@media (max-width: 64rem) {
    html[data-adhd="on"] .matrix { grid-template-columns: minmax(0, 1fr); grid-template-areas: "board" "tray"; }
    html[data-adhd="on"] .matrix__axis { display: none; }
    html[data-adhd="on"] .matrix__board { grid-template-columns: 1fr; grid-template-rows: none; grid-auto-rows: 22rem; height: auto; }
}
</style>
