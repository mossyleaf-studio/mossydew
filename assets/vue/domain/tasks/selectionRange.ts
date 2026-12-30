export function rangeBetween(order: readonly string[], from: string | null, to: string) {
    const start = order.indexOf(from as string);
    const end = order.indexOf(to);
    if (start === -1 || end === -1) return null;
    return order.slice(Math.min(start, end), Math.max(start, end) + 1);
}
