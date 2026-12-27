export function withStorage<T>(use: (storage: Storage) => T): T | null;
export function withStorage<T, F>(use: (storage: Storage) => T, fallback: F): T | F;
export function withStorage(use: (storage: Storage) => unknown, fallback: unknown = null): unknown {
    try {
        return use(window.localStorage);
    } catch {
        return fallback;
    }
}
