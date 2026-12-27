export const HOLD_MS = 500;
export const SLOP_PX = 10;

export const tolerateTremor = (sortable) => {
    if (sortable) queueMicrotask(() => sortable.option('touchStartThreshold', SLOP_PX * window.devicePixelRatio));
};

export function holdGesture({ lift, select }) {
    let origin = null;
    let timer = null;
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
        press({ clientX, clientY }) {
            reset();
            origin = { clientX, clientY };
            timer = setTimeout(() => {
                held = true;
                lift(true);
            }, HOLD_MS);
        },
        move({ clientX, clientY }) {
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
        drop(dropEffect) {
            const chosen = native && dropEffect === 'none';
            reset();
            if (chosen) select();
        },
    };
}
