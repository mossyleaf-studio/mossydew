import { describe, expect, it, vi } from 'vitest';
import { Plus } from '../../icons.ts';
import IconButton from './IconButton.vue';
import { button, find, mount, until } from './mountComponent.ts';

describe('IconButton', () => {
    it('is named by its label, emits one click and shows its label in a tooltip on focus', async () => {
        const onClick = vi.fn();
        await mount(IconButton, { icon: Plus, label: 'Add a task', onClick });

        button('Add a task')!.click();
        button('Add a task')!.focus();

        expect(onClick).toHaveBeenCalledTimes(1);
        await until(() => expect(find('[role="tooltip"]')!.textContent.trim()).toBe('Add a task'));
    });

    it('says it is disabled, stays focusable and does not click', async () => {
        const onClick = vi.fn();
        await mount(IconButton, { icon: Plus, label: 'Add a task', disabled: true, onClick });
        const disabled = button('Add a task')!;

        disabled.click();
        disabled.focus();

        expect(disabled.getAttribute('aria-disabled')).toBe('true');
        expect(disabled.hasAttribute('disabled')).toBe(false);
        expect(document.activeElement).toBe(disabled);
        expect(onClick).not.toHaveBeenCalled();
    });

    it.each([[{ pressed: true }, 'true'], [{ pressed: false }, 'false'], [{}, null]])('says its pressed state when %j', async (props, attribute) => {
        await mount(IconButton, { icon: Plus, label: 'Pin', ...props });

        expect(button('Pin')!.getAttribute('aria-pressed')).toBe(attribute);
    });
});
