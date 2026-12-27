import type { Task } from './task.ts';

export const INBOX = 'inbox';

export function parseSelection(query: unknown): string[] {
    if (typeof query !== 'string' || query === '') return [];
    return [...new Set(query.split(',').filter(Boolean))];
}

export function formatSelection(selection: readonly string[]) {
    return selection.length ? selection.join(',') : undefined;
}

export function matchesSelection(task: Pick<Task, 'projectId'>, selection: readonly string[]) {
    return selection.length === 0 || selection.includes(task.projectId ?? INBOX);
}

export function mergeOrder(allIds: readonly string[], visibleIds: readonly string[]) {
    const visible = new Set(visibleIds);
    const queue = [...visibleIds];
    const order = allIds.map((id) => (visible.has(id) ? queue.shift() : id));
    return [...order, ...queue].filter((id): id is string => Boolean(id));
}
