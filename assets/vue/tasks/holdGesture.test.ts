import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { HOLD_MS, holdGesture } from './holdGesture.ts';

const at = (clientX: number, clientY = 0) => ({ clientX, clientY });

describe('holdGesture', () => {
    let lift: Mock<(lifted: boolean) => void>;
    let select: Mock<() => void>;
    let gesture: ReturnType<typeof holdGesture>;

    beforeEach(() => {
        vi.useFakeTimers();
        lift = vi.fn();
        select = vi.fn();
        gesture = holdGesture({ lift, select });
    });

    afterEach(() => vi.useRealTimers());

    it('selects on release after a hold, tremor included', () => {
        gesture.press(at(100));
        gesture.move(at(106, 6));
        vi.advanceTimersByTime(HOLD_MS);
        expect(lift).toHaveBeenLastCalledWith(true);
        gesture.release();
        expect(select).toHaveBeenCalledOnce();
        expect(lift).toHaveBeenLastCalledWith(false);
    });

    it('ignores a tap, a move before the hold and a move after it', () => {
        gesture.press(at(100));
        vi.advanceTimersByTime(HOLD_MS - 1);
        gesture.release();
        gesture.press(at(100));
        gesture.move(at(120));
        vi.advanceTimersByTime(HOLD_MS);
        gesture.release();
        gesture.press(at(100));
        vi.advanceTimersByTime(HOLD_MS);
        gesture.move(at(100, 20));
        gesture.release();
        expect(select).not.toHaveBeenCalled();
    });

    it('does nothing once the browser takes the pointer', () => {
        gesture.press(at(100));
        gesture.cancel();
        vi.advanceTimersByTime(HOLD_MS);
        gesture.release();
        expect(select).not.toHaveBeenCalled();
    });

    it('selects when a native lift ends without moving', () => {
        gesture.press(at(100));
        gesture.lifted();
        gesture.cancel();
        gesture.move(at(0, 0));
        gesture.drop('none');
        expect(select).toHaveBeenCalledOnce();
    });

    it('leaves a native drag that moved or landed alone', () => {
        gesture.press(at(100));
        gesture.lifted();
        gesture.move(at(200));
        gesture.drop('none');
        gesture.press(at(100));
        gesture.lifted();
        gesture.drop('move');
        gesture.reset();
        gesture.lifted();
        gesture.drop('none');
        expect(select).not.toHaveBeenCalled();
    });
});
