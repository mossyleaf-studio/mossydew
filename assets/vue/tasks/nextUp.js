export const SWAP_COUNT = 5;

export const shownEntry = (next, shownId) => next.find((entry) => entry.task.id === shownId) ?? next[0] ?? null;

export const entryFor = (next, task) => next.find((entry) => entry.task.id === task.id || entry.task.parentId === task.id) ?? null;

export function swapTo(next, shownId) {
    const choices = next.slice(0, SWAP_COUNT);
    const index = choices.findIndex((entry) => entry.task.id === shownId);
    return choices[(index + 1) % choices.length].task.id;
}

export function pickedOn(stored, date) {
    try {
        const pick = JSON.parse(stored);
        return pick?.date === date ? pick.id ?? null : null;
    } catch {
        return null;
    }
}
