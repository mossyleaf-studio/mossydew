import { computed, nextTick, onBeforeUnmount, onMounted, type Ref, type ShallowRef } from 'vue';
import { adhdMode } from '../../application/useAdhdMode.ts';
import { useSelection, useSelectionRows } from '../../application/useSelection.ts';
import type { Task } from '../../domain/tasks/task.ts';

export function useSelectableRow(task: () => Task, done: Ref<boolean>, line: Readonly<ShallowRef<HTMLElement | null>>) {
    const selection = useSelection();
    const rows = useSelectionRows();
    const id = task().id;

    onMounted(() => rows.show(id, task));
    onBeforeUnmount(() => rows.hide(id, task));

    const selected = computed(() => selection.has(task()));
    const selectMode = computed(() => (selection.active.value || (adhdMode.value && selection.selecting.value)) && !done.value);

    function select() {
        if (!done.value) selection.toggle(task());
    }

    function extend() {
        const order = [...document.querySelectorAll<HTMLElement>('[data-task]')].flatMap((row) => row.dataset['task'] ?? []);
        if (rows.extend(task(), order)) window.getSelection()?.removeAllRanges();
    }

    async function selectFromMenu() {
        select();
        await nextTick();
        const selector = line.value?.querySelector<HTMLElement>('.task-row__selector');
        if (!selector) return;
        selector.focus();
        requestAnimationFrame(() => requestAnimationFrame(() => line.value?.scrollIntoView({ block: 'nearest' })));
    }

    function selectKey(event: KeyboardEvent) {
        if (![' ', 'Enter', 'x'].includes(event.key)) return;
        event.preventDefault();
        select();
    }

    return { selected, selectMode, select, extend, selectFromMenu, selectKey };
}
