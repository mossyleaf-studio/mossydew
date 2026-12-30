import { reactive } from 'vue';
import type { Task } from '../domain/tasks/task.ts';

export const pendingDeletes = reactive(new Set<string>());

type Entry = Partial<Pick<Task, 'id' | 'parentId'>> & { task?: Entry; tasks?: Entry[] };

const pending = (entry: Entry | null | undefined, ids: ReadonlySet<unknown>) => [entry?.id, entry?.parentId, entry?.task?.id, entry?.task?.parentId].some((id) => ids.has(id));

function keep(list: Entry[], ids: ReadonlySet<unknown>): Entry[] {
    const kept = list.flatMap((entry): Entry[] => {
        if (pending(entry, ids)) return [];
        if (!Array.isArray(entry?.tasks)) return [entry];
        const tasks = keep(entry.tasks, ids);
        if (tasks === entry.tasks) return [entry];
        return tasks.length ? [{ ...entry, tasks }] : [];
    });
    return kept.length === list.length && kept.every((entry, index) => entry === list[index]) ? list : kept;
}

export function withoutPending<P>(payload: P, ids?: ReadonlySet<string>): P;
export function withoutPending(payload: unknown, ids: ReadonlySet<string> = pendingDeletes): unknown {
    if (ids.size === 0 || payload === null || typeof payload !== 'object') return payload;
    if (Array.isArray(payload)) return keep(payload, ids);
    const entries = Object.entries(payload).map(([key, value]) => [key, Array.isArray(value) ? keep(value, ids) : value]);
    return entries.some(([key, value]) => value !== (payload as Record<string, unknown>)[key]) ? Object.fromEntries(entries) : payload;
}
