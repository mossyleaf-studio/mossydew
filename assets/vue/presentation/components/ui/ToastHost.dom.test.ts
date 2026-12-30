import { describe, expect, it, vi } from 'vitest';
import { useToast } from '../../../application/useToast.ts';
import { button, find, mount, until } from './mountComponent.ts';
import ToastHost from './ToastHost.vue';

const toasts = () => [...document.querySelectorAll<HTMLElement>('[data-test="toast"]')];
const announced = (text: string) => [...document.querySelectorAll('[aria-live]')].find((region) => region.textContent!.includes(text));

async function sendWithAction(path = '/') {
    await mount(ToastHost, {}, { path });
    const action = { label: 'Undo', run: vi.fn(), expire: vi.fn() };
    useToast().success('Task moved', action);
    await until(() => expect(toasts()).toHaveLength(1));

    return action;
}

describe('ToastHost', () => {
    it('shows each message with its text and type', async () => {
        await mount(ToastHost);
        expect(toasts()).toEqual([]);
        const toast = useToast();

        toast.success('Saved');
        toast.error('Refused');
        toast.info('Synced');

        await until(() => expect(toasts()).toHaveLength(3));
        expect(toasts().map((item) => [item.textContent!.trim(), item.classList[1]])).toEqual([
            ['Saved', 'toast--success'],
            ['Refused', 'toast--error'],
            ['Synced', 'toast--info'],
        ]);
    });

    it.each([['error', 'assertive'], ['success', 'polite']] as const)('announces an %s message as %s', async (type, urgency) => {
        await mount(ToastHost);
        expect(toasts()).toEqual([]);

        useToast()[type](`A ${type}`);

        await until(() => expect(announced(`A ${type}`)!.getAttribute('aria-live')).toBe(urgency));
    });

    it('runs the action once, goes away and does not expire', async () => {
        const action = await sendWithAction();

        button('Undo')!.click();

        await until(() => expect(toasts()).toEqual([]));
        expect(action.run).toHaveBeenCalledTimes(1);
        expect(action.expire).not.toHaveBeenCalled();
    });

    it('expires once without running the action when closed', async () => {
        const action = await sendWithAction();

        button('Close')!.click();

        await until(() => expect(toasts()).toEqual([]));
        expect(action.expire).toHaveBeenCalledTimes(1);
        expect(action.run).not.toHaveBeenCalled();
    });

    it.each([['/focus', true, 'Task moved'], ['/', false, null]])('places the toasts for the page %s', async (path, top, title) => {
        await sendWithAction(path);

        expect(find('ol')!.classList.contains('toast-host--top')).toBe(top);
        expect(toasts()[0]!.querySelector('.toast__message')!.getAttribute('title')).toBe(title);
    });
});
