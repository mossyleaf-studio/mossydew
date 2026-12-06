import { afterEach, describe, expect, it, vi } from 'vitest';
import { useToast } from './useToast.js';

describe('useToast', () => {
    const toast = useToast();

    afterEach(() => {
        [...toast.toasts].forEach((entry) => toast.dismiss(entry.id));
    });

    it('keeps a plain success short and without action', () => {
        toast.success('Saved');

        expect(toast.toasts.at(-1)).toMatchObject({ message: 'Saved', action: null, duration: 3500 });
    });

    it('keeps a success with an action longer and runs the action', () => {
        const run = vi.fn();
        toast.success('Moved', { label: 'Undo', run });

        const last = toast.toasts.at(-1);
        expect(last.action.label).toBe('Undo');
        expect(last.duration).toBe(8000);
        last.action.run();
        expect(run).toHaveBeenCalledOnce();
    });
});
