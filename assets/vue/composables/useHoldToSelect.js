import { onBeforeUnmount, ref } from 'vue';
import { holdGesture } from '../tasks/holdGesture.js';

export function useHoldToSelect(disabled, select) {
    const held = ref(false);
    let touch = false;
    let swallow = false;
    const gesture = holdGesture({
        lift: (on) => { held.value = on; },
        select: () => {
            swallow = true;
            select();
        },
    });

    onBeforeUnmount(gesture.reset);

    return {
        held,
        press(event) {
            swallow = false;
            touch = event.pointerType === 'touch' || event.pointerType === 'pen';
            gesture.reset();
            const control = event.target.closest('button, a, input');
            const own = event.target.closest('.task-row') === event.currentTarget;
            if (touch && own && !disabled() && (!control || control.classList.contains('task-row__title'))) gesture.press(event);
        },
        move: gesture.move,
        release: gesture.release,
        cancel: gesture.cancel,
        lifted: gesture.lifted,
        drop: (event) => gesture.drop(event.dataTransfer.dropEffect),
        menu(event) {
            if (touch) event.preventDefault();
        },
        click(event) {
            if (!swallow) return;
            swallow = false;
            event.preventDefault();
            event.stopPropagation();
        },
    };
}
