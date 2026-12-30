import { beforeEach, describe, expect, it, vi } from 'vitest';

const { patch } = vi.hoisted(() => {
    Object.assign(globalThis, { document: {
        createElement: () => ({}),
        getElementById: () => ({ textContent: JSON.stringify({ settings: { design: 'classic', mysteries: false } }) }),
    } });

    return { patch: vi.fn() };
});

vi.mock('../infrastructure/useApi.ts', () => ({ useApi: () => ({ patch }) }));

import { saveSettings, settings } from './useSettings.ts';

describe('useSettings', () => {
    beforeEach(() => patch.mockReset());

    it('starts from the session', () => {
        expect(settings).toEqual({ design: 'classic', mysteries: false });
    });

    it('applies a change at once and sends only that change', async () => {
        patch.mockResolvedValueOnce({});

        const saved = saveSettings({ design: 'cozy' });

        expect(settings.design).toBe('cozy');
        await saved;
        expect(patch).toHaveBeenCalledWith('/api/me/settings', { design: 'cozy' });
    });

    it('puts back what it changed, and only that, when saving fails', async () => {
        patch.mockRejectedValueOnce(new Error('Network down'));

        const saved = saveSettings({ mysteries: true });
        settings.design = 'classic';

        await expect(saved).rejects.toThrow('Network down');
        expect(settings).toEqual({ design: 'classic', mysteries: false });
    });
});
