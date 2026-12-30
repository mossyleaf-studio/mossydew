export function moveBy<T>(items: readonly T[], index: number, offset: number) {
    const target = index + offset;
    if (target < 0 || target >= items.length) return null;
    const moved = [...items];
    moved.splice(target, 0, ...moved.splice(index, 1));
    return moved;
}
