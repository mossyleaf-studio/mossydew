export const HOLD_MS = 500;
export const SLOP_PX = 10;

interface Tunable {
    option: (name: 'touchStartThreshold', value: number) => void;
}

export const tolerateTremor = (draggable: unknown) => {
    const sortable = draggable as Tunable | null | undefined;
    if (sortable) queueMicrotask(() => sortable.option('touchStartThreshold', SLOP_PX * window.devicePixelRatio));
};

interface Point {
    clientX: number;
    clientY: number;
}

export function holdGesture({ lift, select }: { lift: (lifted: boolean) => void; select: () => void }) {
    let origin: Point | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let held = false;
    let native = false;

    function settle() {
        clearTimeout(timer);
        held = false;
        lift(false);
    }

    function reset() {
        settle();
        origin = null;
        native = false;
    }

    return {
        reset,
        press({ clientX, clientY }: Point) {
            reset();
            origin = { clientX, clientY };
            timer = setTimeout(() => {
                held = true;
                lift(true);
            }, HOLD_MS);
        },
        move({ clientX, clientY }: Point) {
            if (!origin || (!clientX && !clientY)) return;
            if (Math.hypot(clientX - origin.clientX, clientY - origin.clientY) > SLOP_PX) reset();
        },
        release() {
            if (native) return;
            const chosen = held;
            reset();
            if (chosen) select();
        },
        cancel: settle,
        lifted() {
            if (!origin) return;
            clearTimeout(timer);
            native = true;
        },
        drop(dropEffect: string | undefined) {
            const chosen = native && dropEffect === 'none';
            reset();
            if (chosen) select();
        },
    };
}
