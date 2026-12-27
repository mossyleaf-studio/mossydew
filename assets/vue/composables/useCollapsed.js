import { reactive } from 'vue';
import { withStorage } from '../device/storage.js';

const KEY = 'mossydew.collapsed';

function stored() {
    return withStorage((storage) => {
        const ids = JSON.parse(storage.getItem(KEY) ?? '[]');
        return Array.isArray(ids) ? ids : [];
    }, []);
}

const collapsed = reactive(new Set(stored()));

function save() {
    withStorage((storage) => storage.setItem(KEY, JSON.stringify([...collapsed])));
}

export function useCollapsed() {
    return {
        isCollapsed: (task) => collapsed.has(task.id),
        toggle(task, value = !collapsed.has(task.id)) {
            if (value) collapsed.add(task.id);
            else collapsed.delete(task.id);
            save();
        },
    };
}
