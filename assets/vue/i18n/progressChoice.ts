export function progressChoice(done: number, total: number) {
    if (total === 1) return 1;
    return done === 1 ? 0 : done;
}
