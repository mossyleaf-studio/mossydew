export function createNotesSync<T>({ save, delay = 800 }: { save: (snapshot: T) => Promise<boolean>; delay?: number }) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: T | null = null;
    let running: Promise<void> | null = null;

    async function drain() {
        while (pending !== null) {
            const snapshot = pending;
            if (!await save(snapshot)) return;
            if (pending === snapshot) pending = null;
        }
    }

    function flush() {
        clearTimeout(timer);
        running ??= drain().finally(() => { running = null; });

        return running;
    }

    return {
        get dirty() {
            return pending !== null;
        },
        edit(notes: T) {
            pending = notes;
            clearTimeout(timer);
            timer = setTimeout(flush, delay);
        },
        flush,
        reset() {
            clearTimeout(timer);
            pending = null;
        },
    };
}
