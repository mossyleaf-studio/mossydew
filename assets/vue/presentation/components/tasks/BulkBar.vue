<script setup lang="ts">
import { CalendarDays, Check, FolderInput, Grid2x2, Trash2, X } from '../../icons.ts';
import {
    DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger,
} from 'reka-ui';
import { useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import ConfirmButton from '../ui/ConfirmButton.vue';
import { menuKeydown } from '../../composables/menuKeydown.ts';
import { PLANS, useBulkActions } from '../../../application/useBulkActions.ts';
import { useProjects } from '../../../application/useProjects.ts';
import { useSelection } from '../../../application/useSelection.ts';
import { useTaskDrag } from '../../../application/useTaskDrag.ts';
import { QUADRANTS } from '../../../domain/tasks/quadrants.ts';

const { t } = useI18n();
const selection = useSelection();
const drag = useTaskDrag();
const { projects } = useProjects();
const { complete, plan, classify, move, alsoDeleted, remove } = useBulkActions();

const bar = useTemplateRef<HTMLElement>('bar');
watch(bar, (shown, _, onCleanup) => {
    if (!shown) return;
    const observer = new ResizeObserver(() => {
        if (!drag.state.selection && shown.offsetHeight) document.documentElement.style.setProperty('--bulk-bar-height', `${shown.offsetHeight}px`);
    });
    observer.observe(shown, { box: 'border-box' });
    onCleanup(() => observer.disconnect());
});

function leaveDialog(event: Event) {
    if (selection.count.value) return;
    event.preventDefault();
    document.getElementById('main')?.focus({ preventScroll: true });
}
</script>

<template>
    <Transition name="bulk-bar">
        <div v-if="selection.count.value" ref="bar" class="bulk-bar" role="toolbar" :aria-label="t('tasks.bulk.label')">
            <span v-if="drag.state.selection" class="bulk-bar__count tabular" role="status">{{ t('tasks.bulk.dragging', { count: selection.count.value }, selection.count.value) }}</span>
            <template v-else>
                <span class="bulk-bar__count tabular" aria-live="polite">{{ t('tasks.bulk.selected', { count: selection.count.value }, selection.count.value) }}</span>
                <BaseButton variant="secondary" @click="complete"><Check size="1rem" aria-hidden="true" />{{ t('tasks.bulk.complete') }}</BaseButton>
                <DropdownMenuRoot :modal="false">
                    <DropdownMenuTrigger as-child><BaseButton variant="secondary"><CalendarDays size="1rem" aria-hidden="true" />{{ t('tasks.plan.open') }}</BaseButton></DropdownMenuTrigger>
                    <DropdownMenuPortal>
                        <DropdownMenuContent class="popover popover--bounded" :side-offset="6" :collision-padding="8" prioritize-position side="top" @keydown="menuKeydown">
                            <DropdownMenuItem v-for="when in PLANS" :key="when" class="popover__item" @select="plan(when)">{{ t(`tasks.plan.${when}`) }}</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenuPortal>
                </DropdownMenuRoot>
                <DropdownMenuRoot :modal="false">
                    <DropdownMenuTrigger as-child><BaseButton variant="secondary"><Grid2x2 size="1rem" aria-hidden="true" />{{ t('matrix.title') }}</BaseButton></DropdownMenuTrigger>
                    <DropdownMenuPortal>
                        <DropdownMenuContent class="popover popover--bounded task-menu" :side-offset="6" :collision-padding="8" prioritize-position side="top" @keydown="menuKeydown">
                            <DropdownMenuItem v-for="known in QUADRANTS" :key="known.value" class="popover__item" @select="classify(known.value)">
                                <span :class="['task-menu__dot', `task-menu__dot--${known.value}`]" aria-hidden="true" />{{ t(`matrix.quadrants.${known.value}.name`) }}
                            </DropdownMenuItem>
                            <DropdownMenuItem class="popover__item" @select="classify(null)"><span class="task-menu__dot task-menu__dot--unsorted" aria-hidden="true" />{{ t('matrix.unsorted') }}</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenuPortal>
                </DropdownMenuRoot>
                <DropdownMenuRoot :modal="false">
                    <DropdownMenuTrigger as-child><BaseButton variant="secondary"><FolderInput size="1rem" aria-hidden="true" />{{ t('tasks.bulk.move') }}</BaseButton></DropdownMenuTrigger>
                    <DropdownMenuPortal>
                        <DropdownMenuContent class="popover popover--bounded" :side-offset="6" :collision-padding="8" prioritize-position side="top" @keydown="menuKeydown">
                            <DropdownMenuItem class="popover__item" @select="move(null)">{{ t('nav.inbox') }}</DropdownMenuItem>
                            <DropdownMenuItem v-for="project in projects" :key="project.id" class="popover__item" @select="move(project.id)">{{ project.name }}</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenuPortal>
                </DropdownMenuRoot>
                <ConfirmButton :icon="Trash2" :label="t('tasks.bulk.delete')" :title="t('tasks.bulk.deleteTitle', { count: selection.count.value }, selection.count.value)" :consequence="alsoDeleted ? t('tasks.subtasks.deletedToo', { count: alsoDeleted }, alsoDeleted) : undefined" :message="t('tasks.bulk.deleteMessage')" :confirm-label="t('tasks.bulk.deleteConfirm', { count: selection.count.value }, selection.count.value)" @confirm="remove" @close-auto-focus="leaveDialog" />
                <button type="button" class="bulk-bar__clear" :aria-label="t('tasks.bulk.clear')" @click="selection.clear()"><X size="1.125rem" aria-hidden="true" /></button>
            </template>
        </div>
    </Transition>
</template>

<style scoped>
.bulk-bar {
    position: fixed;
    z-index: var(--z-bulk);
    bottom: var(--bulk-bar-bottom);
    left: 50%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    width: max-content;
    max-width: calc(100vw - 2rem);
    padding: var(--space-2) var(--space-3);
    border: var(--border-width) solid var(--color-border-strong);
    border-radius: var(--radius);
    background: var(--color-surface);
    box-shadow: var(--shadow);
    transform: translateX(-50%);
}
.bulk-bar__count { padding: 0 var(--space-2); font-weight: 600; }
.bulk-bar__clear { display: inline-flex; align-items: center; justify-content: center; width: 2.25rem; height: 2.25rem; border: none; border-radius: var(--radius-pill); background: none; color: var(--color-muted); cursor: pointer; }
.bulk-bar__clear:hover { background: var(--color-hover); color: var(--color-text); }
.bulk-bar-enter-from, .bulk-bar-leave-to { opacity: 0; transform: translate(-50%, 0.5rem); }
.bulk-bar-enter-active, .bulk-bar-leave-active { transition: opacity 160ms ease, transform 160ms ease; }

html[data-adhd="on"] .bulk-bar :deep(.button) { min-height: 2.75rem; }
html[data-adhd="on"] .bulk-bar :deep(.icon-button) { width: 2.75rem; height: 2.75rem; }
html[data-adhd="on"] .bulk-bar__clear { width: 2.75rem; height: 2.75rem; }
@media (min-width: 48.0625rem) {
    html[data-adhd="on"] .bulk-bar { left: calc(50% + var(--rail-width) / 2); max-width: calc(100vw - var(--rail-width) - 2rem); }
}
</style>

<style>
html { --bulk-bar-bottom: calc(var(--space-4) + env(safe-area-inset-bottom)); }

@media (max-width: 48rem) {
    html { --bulk-bar-bottom: calc(var(--tab-bar-height) + var(--space-2)); }
}

html:has(.bulk-bar:not(.bulk-bar-leave-active)) {
    --bulk-bar-room: calc(var(--bulk-bar-bottom) + var(--bulk-bar-height, 6rem) + var(--space-2));
}

html[data-tabbing]:has(.bulk-bar:not(.bulk-bar-leave-active)) { scroll-padding-bottom: var(--bulk-bar-room); }

html:has(.bulk-bar:not(.bulk-bar-leave-active)) .shell__main { padding-bottom: var(--bulk-bar-room); scroll-padding-bottom: var(--bulk-bar-room); transition: none; }

@media (max-width: 48rem) {
    html:not([data-tabbing]):has(.bulk-bar:not(.bulk-bar-leave-active)) .task-row { scroll-margin-bottom: var(--bulk-bar-room); }
    html:has(.bulk-bar:not(.bulk-bar-leave-active)) .shell__main:has(.brain-dump--header) { padding-bottom: max(var(--tab-bar-height) + 7rem, var(--bulk-bar-room)); }
}
</style>
