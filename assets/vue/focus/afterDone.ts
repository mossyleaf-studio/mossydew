import { nextStep } from '../tasks/subtasks.ts';
import type { Task } from '../tasks/task.ts';

type Item = Pick<Task, 'id' | 'parentId'>;

export function afterDone<S extends Item & Pick<Task, 'done'>, E extends { task: Item }>(item: Item, siblings: readonly S[], next: readonly E[] | null | undefined) {
    const step = nextStep(siblings.filter((sibling) => sibling.id !== item.id));
    if (step) return { task: step, reason: null, dueOn: null };
    return (next ?? []).find((entry) => entry.task.id !== item.id && entry.task.id !== item.parentId) ?? null;
}
