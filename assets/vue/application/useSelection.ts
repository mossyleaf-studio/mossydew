import { computed, reactive, ref, shallowReactive } from 'vue';
import { rangeBetween } from '../domain/tasks/selectionRange.ts';
import { settling } from './useTaskCompletion.ts';
import type { Task } from '../domain/tasks/task.ts';

const selected = reactive(new Map<string, Task>());
const shown = shallowReactive(new Map<string, () => Task | undefined>());
const active = ref(false);
let anchor: string | null = null;

function toggle(task: Task) {
    anchor = task.id;
    if (selected.has(task.id)) selected.delete(task.id);
    else selected.set(task.id, task);
}

export function useSelectionRows() {
    return {
        show: (id: string, task: () => Task | undefined) => shown.set(id, task),
        hide: (id: string, task: () => Task | undefined) => {
            if (shown.get(id) === task) shown.delete(id);
        },
        extend(task: Task, order: readonly string[]) {
            const ids = rangeBetween(order, anchor, task.id);
            if (ids === null) {
                toggle(task);
                return false;
            }
            ids.map((id) => shown.get(id)?.()).filter((each): each is Task => !!each && !each.done && !settling.has(each.id)).forEach((each) => selected.set(each.id, each));
            return true;
        },
    };
}

export function useSelection() {
    return {
        tasks: computed(() => [...selected.values()].map((task) => shown.get(task.id)?.() ?? task)),
        count: computed(() => selected.size),
        active: computed(() => active.value),
        selecting: computed(() => active.value || selected.size > 0),
        start: () => { active.value = true; },
        has: (task: Pick<Task, 'id'>) => selected.has(task.id),
        toggle,
        clear: () => {
            selected.clear();
            active.value = false;
            anchor = null;
        },
    };
}
