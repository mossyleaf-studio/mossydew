import { h } from 'vue';
import { describe, expect, it } from 'vitest';
import BaseModal from './BaseModal.vue';
import { button, find, mount, nameOf, press, until } from './mountComponent.ts';

const popin = () => find('[role="dialog"]');
const question = () => find('[role="alertdialog"]');
const field = () => find<HTMLInputElement>('input', 'Title');
const FOOTER = () => h('button', { type: 'button' }, 'Save');
const FIELDS = () => [h('input', { 'aria-label': 'Locked', disabled: true }), h('input', { 'aria-label': 'Title' })];
const EXITS: [string, () => void][] = [['Escape', () => press('Escape')], ['the close button', () => button('Close')!.click()]];

async function open(props: Record<string, unknown> = {}, content: () => unknown = FIELDS) {
    const state = await mount(BaseModal, { open: true, title: 'Edit task', ...props }, { slots: { default: content, footer: FOOTER } });
    await until(() => expect(popin()!.contains(document.activeElement)).toBe(true));

    return state;
}

describe('BaseModal', () => {
    it('shows its title, name, content and footer and focuses the first usable field', async () => {
        await open({ name: 'Water the ferns' });

        expect(nameOf(popin()!)).toBe('Edit task');
        expect(popin()!.textContent).toContain('Water the ferns');
        expect(popin()!.contains(field())).toBe(true);
        expect(popin()!.contains(button('Save'))).toBe(true);
        await until(() => expect(document.activeElement).toBe(field()));
    });

    it('focuses the first control of the footer when the content has no field', async () => {
        await open({}, () => h('p', 'Nothing to fill'));

        await until(() => expect(document.activeElement).toBe(button('Save')));
    });

    it.each(EXITS)('closes without a question on %s when nothing changed', async (_exit, leave) => {
        const state = await open();

        leave();

        await until(() => expect(popin()).toBeNull());
        expect(state.open).toBe(false);
        expect(question()).toBeNull();
    });

    it.each(EXITS)('asks before leaving on %s when something changed', async (_exit, leave) => {
        const state = await open({ changed: true, name: 'Water the ferns' });

        leave();

        await until(() => expect(nameOf(question()!)).toBe('Leave without saving?'));
        expect(question()!.textContent).toContain('“Water the ferns”');
        expect(state.open).toBe(true);
    });

    it('names the pop-in by its title in the question when it has no name', async () => {
        await open({ changed: true });

        press('Escape');

        await until(() => expect(question()!.textContent).toContain('“Edit task”'));
    });

    it('keeps what was typed and gives the focus back on Keep editing', async () => {
        const state = await open({ changed: true });
        await until(() => expect(document.activeElement).toBe(field()));
        field()!.value = 'Repot';
        press('Escape');
        await until(() => expect(question()).not.toBeNull());

        button('Keep editing')!.click();

        await until(() => expect(question()).toBeNull());
        await until(() => expect(document.activeElement).toBe(field()));
        expect(field()!.value).toBe('Repot');
        expect(state.open).toBe(true);
    });

    it('closes both on Discard changes', async () => {
        const state = await open({ changed: true });
        press('Escape');
        await until(() => expect(question()).not.toBeNull());

        button('Discard changes')!.click();

        await until(() => expect(popin()).toBeNull());
        await until(() => expect(question()).toBeNull());
        expect(state.open).toBe(false);
    });

    it.each(EXITS)('ignores %s when locked', async (_exit, leave) => {
        const state = await open({ locked: true });

        leave();
        await new Promise((resolve) => setTimeout(resolve));

        expect(button('Close')!.getAttribute('aria-disabled')).toBe('true');
        expect(popin()).not.toBeNull();
        expect(question()).toBeNull();
        expect(state.open).toBe(true);
    });
});
