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

function extend(task: Task) {
    const order = [...document.querySelectorAll<HTMLElement>('[data-task]')].flatMap((row) => row.dataset['task'] ?? []);
    const ids = rangeBetween(order, anchor, task.id);
    if (ids === null) {
        toggle(task);
        return;
    }
    ids.map((id) => shown.get(id)?.()).filter((each): each is Task => !!each && !each.done && !settling.has(each.id)).forEach((each) => selected.set(each.id, each));
    window.getSelection()?.removeAllRanges();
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
        extend,
        show: (id: string, task: () => Task | undefined) => shown.set(id, task),
        hide: (id: string, task: () => Task | undefined) => {
            if (shown.get(id) === task) shown.delete(id);
        },
        clear: () => {
            selected.clear();
            active.value = false;
            anchor = null;
        },
    };
}
