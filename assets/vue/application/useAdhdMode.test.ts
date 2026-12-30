import { describe, expect, it, vi } from 'vitest';

const { patch } = vi.hoisted(() => {
    Object.assign(globalThis, { document: {
        createElement: () => ({}),
        documentElement: { dataset: {} },
        getElementById: () => ({ textContent: JSON.stringify({ settings: { adhdMode: true } }) }),
    } });

    return { patch: vi.fn() };
});

vi.mock('../infrastructure/useApi.ts', () => ({ useApi: () => ({ patch }) }));

import { adhdMode, chooseAdhdMode } from './useAdhdMode.ts';
import { useToast } from './useToast.ts';

vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));

describe('useAdhdMode', () => {
    it('starts from the session', () => {
        expect(adhdMode.value).toBe(true);
        expect(document.documentElement.dataset['adhd']).toBe('on');
    });

    it('switches off at once and saves it', async () => {
        patch.mockResolvedValueOnce({});

        await chooseAdhdMode(false);

        expect(patch).toHaveBeenCalledWith('/api/me/settings', { adhdMode: false });
        expect(adhdMode.value).toBe(false);
        expect(document.documentElement.dataset['adhd']).toBeUndefined();
    });

    it('rolls back with an error toast when saving fails', async () => {
        let reject!: (reason: Error) => void;
        patch.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));

        const done = chooseAdhdMode(true);

        expect(adhdMode.value).toBe(true);
        expect(document.documentElement.dataset['adhd']).toBe('on');

        reject(new Error('Network down'));
        await done;

        expect(adhdMode.value).toBe(false);
        expect(document.documentElement.dataset['adhd']).toBeUndefined();
        expect(useToast().toasts).toContainEqual(expect.objectContaining({ type: 'error', message: 'Network down' }));
    });
});
