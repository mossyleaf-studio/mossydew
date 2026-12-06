import { describe, expect, it, vi } from 'vitest';

const { put } = vi.hoisted(() => {
    globalThis.document = {
        createElement: () => ({}),
        documentElement: { dataset: {} },
        getElementById: () => ({ textContent: JSON.stringify({ adhdMode: true }) }),
    };

    return { put: vi.fn() };
});

vi.mock('./useApi.js', () => ({ useApi: () => ({ put }) }));

import { adhdMode, chooseAdhdMode } from './useAdhdMode.js';
import { useToast } from './useToast.js';

describe('useAdhdMode', () => {
    it('starts from the session', () => {
        expect(adhdMode.value).toBe(true);
        expect(document.documentElement.dataset.adhd).toBe('on');
    });

    it('switches off at once and saves it', async () => {
        put.mockResolvedValueOnce({});

        await chooseAdhdMode(false);

        expect(put).toHaveBeenCalledWith('/api/me/adhd-mode', { enabled: false });
        expect(adhdMode.value).toBe(false);
        expect(document.documentElement.dataset.adhd).toBeUndefined();
    });

    it('rolls back with an error toast when saving fails', async () => {
        let reject;
        put.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));

        const done = chooseAdhdMode(true);

        expect(adhdMode.value).toBe(true);
        expect(document.documentElement.dataset.adhd).toBe('on');

        reject(new Error('Network down'));
        await done;

        expect(adhdMode.value).toBe(false);
        expect(document.documentElement.dataset.adhd).toBeUndefined();
        expect(useToast().toasts).toContainEqual(expect.objectContaining({ type: 'error', message: 'Network down' }));
    });
});
