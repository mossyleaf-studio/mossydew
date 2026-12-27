export function withStorage(use, fallback = null) {
    try {
        return use(window.localStorage);
    } catch {
        return fallback;
    }
}
