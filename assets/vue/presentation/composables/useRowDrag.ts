import type { Task } from '../../domain/tasks/task.ts';
import { computed, ref, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { useHoldToSelect } from './useHoldToSelect.ts';
import { useSelection } from '../../application/useSelection.ts';
import { useTaskChanges } from '../../application/useTaskChanges.ts';
import { useTaskDrag } from '../../application/useTaskDrag.ts';
import { useToast } from '../../application/useToast.ts';
import { canNest } from '../../domain/tasks/subtasks.ts';

export function useRowDrag(
    row: { readonly task: Task; readonly nestable?: boolean },
    { done, selected, selectMode, hold }: { done: Ref<boolean>; selected: Ref<boolean>; selectMode: Ref<boolean>; hold: ReturnType<typeof useHoldToSelect> },
) {
    const { t } = useI18n();
    const changes = useTaskChanges();
    const drag = useTaskDrag();
    const toast = useToast();
    const selection = useSelection();
    const dropping = ref(false);

    const draggable = computed(() => row.nestable && !done.value && (selection.count.value ? selected.value : !selectMode.value));
    const dragged = computed(() => drag.state.tasks.some((each) => each.id === row.task.id));

    function onDragStart(event: DragEvent) {
        hold.lifted();
        if (!draggable.value) return;
        drag.start(row.task, selected.value ? selection.tasks.value : null);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer?.setData('text/plain', row.task.title);
    }

    function onDragEnd(event: DragEvent) {
        hold.drop(event);
        drag.end();
    }

    function onDragOver(event: DragEvent) {
        if (!row.nestable || drag.state.selection || !canNest(drag.state.task, row.task)) return;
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
        if (!task || !row.nestable || drag.state.selection || !canNest(task, row.task)) return;
        event.preventDefault();
        drag.end();
        if (await changes.nest(task, row.task)) toast.success(t('tasks.subtasks.nested', { title: task.title, parent: row.task.title }));
    }

    return { draggable, dragged, dropping, onDragStart, onDragEnd, onDragOver, onDragLeave, onDrop };
}
