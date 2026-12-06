export const shownEntry = (next, shownId) => next.find((entry) => entry.task.id === shownId) ?? next[0] ?? null;

export function swapTo(next, shownId) {
    const index = next.findIndex((entry) => entry.task.id === shownId);
    return next[(index + 1) % next.length].task.id;
}
