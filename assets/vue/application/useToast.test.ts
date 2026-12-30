import { afterEach, describe, expect, it, vi } from 'vitest';
import { useToast } from './useToast.ts';

vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));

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

        const last = toast.toasts.at(-1)!;
        expect(last.action!.label).toBe('Undo');
        expect(last.duration).toBe(8000);
        last.action!.run();
        expect(run).toHaveBeenCalledOnce();
    });

    it('returns the id of the toast it shows so it can be closed', () => {
        const id = toast.success('Done', { label: 'Undo', run: vi.fn() });

        expect(toast.toasts.at(-1)!.id).toBe(id);
        toast.dismiss(id);
        expect(toast.toasts.some((entry) => entry.id === id)).toBe(false);
    });

    it('runs expire once when the toast closes without its action', async () => {
        const run = vi.fn();
        const expire = vi.fn();
        toast.success('Deleted', { label: 'Undo', run, expire });
        const { id } = toast.toasts.at(-1)!;

        toast.dismiss(id);
        toast.dismiss(id);
        await Promise.resolve();

        expect(expire).toHaveBeenCalledOnce();
        expect(run).not.toHaveBeenCalled();
    });

    it('never runs expire once the action ran', async () => {
        const run = vi.fn();
        const expire = vi.fn();
        toast.success('Deleted', { label: 'Undo', run, expire });
        const last = toast.toasts.at(-1)!;

        toast.act(last);
        toast.dismiss(last.id);
        await Promise.resolve();

        expect(run).toHaveBeenCalledOnce();
        expect(expire).not.toHaveBeenCalled();
    });
});
