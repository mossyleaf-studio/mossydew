import { computed, reactive, ref, shallowReactive } from 'vue';
import { rangeBetween } from '../tasks/selectionRange.js';
import { settling } from './useTaskActions.js';

const selected = reactive(new Map());
const shown = shallowReactive(new Map());
const active = ref(false);
let anchor = null;

function toggle(task) {
    anchor = task.id;
    if (selected.has(task.id)) selected.delete(task.id);
    else selected.set(task.id, task);
}

function extend(task) {
    const order = [...document.querySelectorAll('[data-task]')].map((row) => row.dataset.task);
    const ids = rangeBetween(order, anchor, task.id);
    if (ids === null) {
        toggle(task);
        return;
    }
    ids.map((id) => shown.get(id)?.()).filter((each) => each && !each.done && !settling.has(each.id)).forEach((each) => selected.set(each.id, each));
    window.getSelection()?.removeAllRanges();
}

export function useSelection() {
    return {
        tasks: computed(() => [...selected.values()].map((task) => shown.get(task.id)?.() ?? task)),
        count: computed(() => selected.size),
        active: computed(() => active.value),
        selecting: computed(() => active.value || selected.size > 0),
        start: () => { active.value = true; },
        has: (task) => selected.has(task.id),
        toggle,
        extend,
        show: (id, task) => shown.set(id, task),
        hide: (id, task) => {
            if (shown.get(id) === task) shown.delete(id);
        },
        clear: () => {
            selected.clear();
            active.value = false;
            anchor = null;
        },
    };
}
