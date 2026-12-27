export function movePayload(task, projectId) {
    return {
        title: task.title,
        notes: task.notes,
        projectId,
        dueOn: task.dueOn,
        recurrence: task.recurrence ? { interval: task.recurrence.interval, unit: task.recurrence.unit } : null,
    };
}

export function subtasksFirst(tasks) {
    return [...tasks].sort((a, b) => Number(!a.parentId) - Number(!b.parentId));
}

export function subtasksDeletedToo(tasks) {
    const selected = new Set(tasks.map((task) => task.id));
    return tasks.reduce((count, task) => count + task.subtaskCount - (selected.has(task.parentId) ? 1 : 0), 0);
}

export async function runEach(tasks, action) {
    const passed = [];
    const errors = [];
    for (const task of tasks) {
        try {
            await action(task);
            passed.push(task);
        } catch (error) {
            errors.push(error.message);
        }
    }
    return { done: passed.length, failed: errors.length, error: errors[0] ?? null, passed };
}

export function stillThere(tasks, deleted) {
    const gone = new Set(deleted.map((task) => task.id));
    return tasks.filter((task) => !gone.has(task.id) && !gone.has(task.parentId));
}

export const undoOrder = (tasks) => [...tasks].reverse();
