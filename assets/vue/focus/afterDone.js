import { nextStep } from '../tasks/subtasks.js';

export function afterDone(item, siblings, next) {
    const step = nextStep(siblings.filter((sibling) => sibling.id !== item.id));
    if (step) return { task: step, reason: null, dueOn: null };
    return (next ?? []).find((entry) => entry.task.id !== item.id && entry.task.id !== item.parentId) ?? null;
}
