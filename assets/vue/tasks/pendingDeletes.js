import { reactive } from 'vue';

export const pendingDeletes = reactive(new Set());

const pending = (entry, ids) => [entry?.id, entry?.parentId, entry?.task?.id, entry?.task?.parentId].some((id) => ids.has(id));

function keep(list, ids) {
    const kept = list.filter((entry) => !pending(entry, ids));
    return kept.length === list.length ? list : kept;
}

export function withoutPending(payload, ids = pendingDeletes) {
    if (ids.size === 0 || payload === null || typeof payload !== 'object') return payload;
    if (Array.isArray(payload)) return keep(payload, ids);
    const entries = Object.entries(payload).map(([key, value]) => [key, Array.isArray(value) ? keep(value, ids) : value]);
    return entries.some(([key, value]) => value !== payload[key]) ? Object.fromEntries(entries) : payload;
}
