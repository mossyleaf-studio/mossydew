import { reactive } from 'vue';
import { describe, expect, it } from 'vitest';
import { useChanged } from './useChanged.js';

describe('useChanged', () => {
    const form = reactive({ title: 'Walk', ids: ['a', 'b'] });
    const { changed, take } = useChanged(() => ({ title: form.title, ids: [...form.ids].sort() }));

    it('is unchanged before a copy is taken', () => {
        expect(changed.value).toBe(false);
    });

    it('sees an edit and forgets it once put back', () => {
        take();
        form.title = 'Run';
        expect(changed.value).toBe(true);
        form.title = 'Walk';
        expect(changed.value).toBe(false);
    });

    it('compares the values it is given, not their history', () => {
        take();
        form.ids = ['b', 'a'];
        expect(changed.value).toBe(false);
    });

    it('takes a new copy', () => {
        form.title = 'Swim';
        take();
        expect(changed.value).toBe(false);
    });
});
