import { onBeforeUnmount, ref } from 'vue';
import { holdGesture } from '../tasks/holdGesture.ts';

export function useHoldToSelect(disabled: () => boolean, select: () => void) {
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
        press(event: PointerEvent) {
            swallow = false;
            touch = event.pointerType === 'touch' || event.pointerType === 'pen';
            gesture.reset();
            const target = event.target as Element;
            const control = target.closest('button, a, input');
            const own = target.closest('.task-row') === event.currentTarget;
            if (touch && own && !disabled() && (!control || control.classList.contains('task-row__title'))) gesture.press(event);
        },
        move: gesture.move,
        release: gesture.release,
        cancel: gesture.cancel,
        lifted: gesture.lifted,
        drop: (event: DragEvent) => gesture.drop(event.dataTransfer?.dropEffect),
        key() {
            touch = false;
        },
        menu(event: Event) {
            if (touch) event.preventDefault();
            return !touch;
        },
        click(event: Event) {
            if (!swallow) return;
            swallow = false;
            event.preventDefault();
            event.stopPropagation();
        },
    };
}
