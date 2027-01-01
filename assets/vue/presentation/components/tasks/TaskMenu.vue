<script setup lang="ts">
import type { Quadrant, Task } from '../../../domain/tasks/task.ts';
import { computed, ref, useTemplateRef } from 'vue';
import { Ellipsis } from '../../icons.ts';
import {
    DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuPortal, DropdownMenuRadioGroup, DropdownMenuRadioItem,
    DropdownMenuRoot, DropdownMenuSeparator, DropdownMenuTrigger,
} from 'reka-ui';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import ConfirmDialog from '../ui/ConfirmDialog.vue';
import { menuKeydown } from '../../composables/menuKeydown.ts';
import { adhdMode } from '../../../application/useAdhdMode.ts';
import { useParentSheet } from '../../../application/useParentSheet.ts';
import { useStepSheet } from '../../../application/useStepSheet.ts';
import { useTaskChanges } from '../../../application/useTaskChanges.ts';
import { deleteConsequence } from '../../../domain/tasks/deleteConsequence.ts';
import { QUADRANTS } from '../../../domain/tasks/quadrants.ts';
import { canMakeSmaller } from '../../../domain/tasks/subtasks.ts';

const props = defineProps<{
    task: Task;
    selected?: boolean;
    inFocus?: boolean;
    disabled?: boolean;
    removed?: (id: string) => void;
}>();
const emit = defineEmits<{ edit: []; classify: [quadrant: Quadrant | null]; addSubtask: []; promote: []; select: [] }>();

const { t } = useI18n();
const router = useRouter();
const UNSORTED = 'unsorted' as const;
const stepSheet = useStepSheet();
const parentSheet = useParentSheet();

const changes = useTaskChanges();
const open = ref(false);
const confirming = ref(false);
const point = ref<{ getBoundingClientRect: () => DOMRect }>();
const trigger = useTemplateRef('trigger');
const consequence = computed(() => deleteConsequence(props.task.subtaskCount, Boolean(props.task.recurrence), t, t('tasks.editor.noMoreRepeats')));

function onOpen(value: boolean) {
    if (value) point.value = undefined;
    open.value = value;
}

function openAt(x: number, y: number) {
    point.value = { getBoundingClientRect: () => new DOMRect(x, y, 0, 0) };
    open.value = true;
}

defineExpose({ openAt });

function keepForDialog(event: Event) {
    if (confirming.value) event.preventDefault();
}

async function remove() {
    const { task, removed } = props;
    if (await changes.remove(task)) removed?.(task.id);
}

function ignoreRightRelease(event: PointerEvent) {
    if (event.button === 2 || event.ctrlKey) event.stopPropagation();
}

function focusTrigger(event: Event) {
    event.preventDefault();
    (trigger.value?.$el as HTMLElement | undefined)?.focus();
}

const quadrant = computed({
    get: () => props.task.quadrant ?? UNSORTED,
    set: (value: Quadrant | typeof UNSORTED) => emit('classify', value === UNSORTED ? null : value),
});
</script>

<template>
    <DropdownMenuRoot :open="open" :modal="false" @update:open="onOpen">
        <DropdownMenuTrigger ref="trigger" class="task-menu__trigger" :disabled="disabled" :aria-label="t('tasks.menu.open', { title: task.title })">
            <Ellipsis size="1.125rem" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
            <DropdownMenuContent class="popover popover--bounded task-menu" v-bind="point ? { reference: point } : {}" :side-offset="4" :collision-padding="8" prioritize-position :align="point ? 'start' : 'end'" @keydown="menuKeydown" @contextmenu.prevent @pointerup.capture="ignoreRightRelease" @close-auto-focus="keepForDialog">
                <DropdownMenuItem v-if="adhdMode && !inFocus" class="popover__item" @select="router.push({ name: 'focus', params: { id: task.id } })">{{ t('tasks.menu.focus') }}</DropdownMenuItem>
                <DropdownMenuItem v-if="adhdMode && canMakeSmaller(task)" class="popover__item" @select="stepSheet.open(task)">{{ t('tasks.menu.makeSmaller') }}</DropdownMenuItem>
                <DropdownMenuItem class="popover__item" @select="emit('edit')">{{ t('tasks.menu.edit') }}<kbd v-if="!inFocus" class="popover__hint">e</kbd></DropdownMenuItem>
                <DropdownMenuItem v-if="!task.parentId && !inFocus" class="popover__item" @select="emit('addSubtask')">{{ t('tasks.menu.addSubtask') }}<kbd class="popover__hint">s</kbd></DropdownMenuItem>
                <DropdownMenuItem v-if="task.parentId" class="popover__item" @select="emit('promote')">{{ t('tasks.menu.promote') }}</DropdownMenuItem>
                <DropdownMenuItem v-if="adhdMode && !task.parentId && !task.subtaskCount && !task.recurrence" class="popover__item" @select="parentSheet.open(task)">{{ t('tasks.menu.nest') }}</DropdownMenuItem>
                <DropdownMenuItem v-if="!inFocus" class="popover__item" @select="emit('select')">{{ t(selected ? 'tasks.menu.deselect' : 'tasks.menu.select') }}<kbd class="popover__hint">x</kbd></DropdownMenuItem>
                <DropdownMenuSeparator class="popover__separator" />
                <DropdownMenuLabel class="popover__label">{{ t('matrix.title') }}</DropdownMenuLabel>
                <DropdownMenuRadioGroup v-model="quadrant">
                    <DropdownMenuRadioItem v-for="known in QUADRANTS" :key="known.value" :value="known.value" class="popover__item">
                        <span :class="['task-menu__dot', `task-menu__dot--${known.value}`]" aria-hidden="true" />
                        {{ t(`matrix.quadrants.${known.value}.name`) }}
                        <span class="popover__hint">{{ t(`matrix.quadrants.${known.value}.plain`) }}</span>
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem :value="UNSORTED" class="popover__item">
                        <span class="task-menu__dot task-menu__dot--unsorted" aria-hidden="true" />{{ t('matrix.unsorted') }}
                    </DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator class="popover__separator" />
                <DropdownMenuItem class="popover__item popover__item--danger" @select="confirming = true">{{ t('tasks.editor.delete') }}</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenuPortal>
    </DropdownMenuRoot>
    <ConfirmDialog v-model:open="confirming" :action="t('tasks.editor.deleteTitle', { title: task.title })" :consequence="consequence" :message="t('tasks.editor.deleteMessage')" :confirm-label="t('tasks.editor.delete')" @confirm="remove" @close-auto-focus="focusTrigger" />
</template>

<style scoped>
.task-menu__trigger { display: inline-flex; align-items: center; justify-content: center; width: 2.25rem; height: 2.25rem; border: none; border-radius: var(--radius-pill); background: none; color: var(--color-muted); cursor: pointer; }
.task-menu__trigger:hover:not(:disabled), .task-menu__trigger[data-state="open"] { color: var(--color-text); background: var(--color-hover); }
.task-menu__trigger:disabled { opacity: 0.5; cursor: default; }
</style>

<style>
.task-menu { min-width: 17rem; }
html[data-adhd="on"] .task-menu__trigger { width: 2.75rem; height: 2.75rem; }
.task-menu kbd { font-family: inherit; }
.task-menu__dot { width: 0.625rem; height: 0.625rem; border-radius: 50%; flex-shrink: 0; }
.task-menu__dot--do_first { background: var(--quadrant-do-first); }
.task-menu__dot--schedule { background: var(--quadrant-schedule); }
.task-menu__dot--delegate { background: var(--quadrant-delegate); }
.task-menu__dot--eliminate { background: var(--quadrant-eliminate); }
.task-menu__dot--unsorted { background: var(--quadrant-unsorted); }
</style>
