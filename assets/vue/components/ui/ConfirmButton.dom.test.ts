import { nextTick } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import { Trash2 } from '../../icons.ts';
import ConfirmButton from './ConfirmButton.vue';
import { button, find, mount, nameOf, press, until } from './mountComponent.ts';

const PROPS = { label: 'Delete', confirmLabel: 'Delete for good', message: 'This cannot be undone.' };
const LOOKS: [string, Record<string, unknown>][] = [['text', {}], ['icon', { icon: Trash2 }], ['danger-text', { variant: 'danger-text', icon: Trash2 }]];
const dialog = () => find('[role="alertdialog"]');

async function open(props = {}) {
    const onConfirm = vi.fn();
    await mount(ConfirmButton, { ...PROPS, ...props, onConfirm });
    button('Delete')!.click();
    await until(() => expect(dialog()).not.toBeNull());

    return onConfirm;
}

describe('ConfirmButton', () => {
    it.each(LOOKS)('asks before confirming, in the %s look', async (_look, props) => {
        const onConfirm = await open(props);

        expect(nameOf(dialog()!)).toBe('Delete?');
        expect(dialog()!.textContent).toContain('This cannot be undone.');
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it.each(LOOKS)('titles the confirmation with its title, in the %s look', async (_look, props) => {
        await mount(ConfirmButton, { ...PROPS, ...props, title: 'Delete the project' });

        (button('Delete') ?? button('Delete the project'))!.click();

        await until(() => expect(nameOf(dialog()!)).toBe('Delete the project?'));
    });

    it('shows the consequence only when there is one', async () => {
        await open({ consequence: 'Its 3 tasks go too.' });

        expect([...dialog()!.querySelectorAll('p')].map((line) => line.textContent)).toEqual(['Its 3 tasks go too.', 'This cannot be undone.']);
    });

    it('leaves no empty line without a consequence', async () => {
        await open();

        expect([...dialog()!.querySelectorAll('p')].map((line) => line.textContent)).toEqual(['This cannot be undone.']);
    });

    it.each([['Cancel', () => button('Cancel')!.click()], ['Escape', () => press('Escape')]])('closes without confirming on %s', async (_answer, answer) => {
        const onConfirm = await open();

        answer();

        await until(() => expect(dialog()).toBeNull());
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it('confirms once and closes', async () => {
        const onConfirm = await open();

        button('Delete for good')!.click();

        await until(() => expect(dialog()).toBeNull());
        expect(onConfirm).toHaveBeenCalledTimes(1);
    });

    it.each(LOOKS)('opens nothing when disabled, in the %s look', async (_look, props) => {
        await mount(ConfirmButton, { ...PROPS, ...props, disabled: true });

        button('Delete')!.click();
        await nextTick();

        expect(dialog()).toBeNull();
    });
});
