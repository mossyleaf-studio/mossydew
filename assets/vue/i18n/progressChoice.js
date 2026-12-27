export function progressChoice(done, total) {
    if (total === 1) return 1;
    return done === 1 ? 0 : done;
}
