import { computed, reactive, ref } from 'vue';
import { rangeBetween } from '../tasks/selectionRange.js';
import { settling } from './useTaskActions.js';

const selected = reactive(new Map());
const shown = new Map();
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
        tasks: computed(() => [...selected.values()]),
        count: computed(() => selected.size),
        selecting: computed(() => active.value || selected.size > 0),
        start: () => { active.value = true; },
        has: (task) => selected.has(task.id),
        toggle,
        extend,
        show: (id, task) => shown.set(id, task),
        hide: (id) => shown.delete(id),
        clear: () => {
            selected.clear();
            active.value = false;
            anchor = null;
        },
    };
}
