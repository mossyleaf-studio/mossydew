import { reactive } from 'vue';
import { withStorage } from '../infrastructure/device/storage.ts';
import type { Task } from '../domain/tasks/task.ts';

const KEY = 'mossydew.collapsed';

function stored() {
    return withStorage((storage) => {
        const ids: unknown = JSON.parse(storage.getItem(KEY) ?? '[]');
        return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
    }, []);
}

const collapsed = reactive(new Set(stored()));

function save() {
    withStorage((storage) => storage.setItem(KEY, JSON.stringify([...collapsed])));
}

export function useCollapsed() {
    return {
        isCollapsed: (task: Pick<Task, 'id'>) => collapsed.has(task.id),
        toggle(task: Pick<Task, 'id'>, value = !collapsed.has(task.id)) {
            if (value) collapsed.add(task.id);
            else collapsed.delete(task.id);
            save();
        },
    };
}
