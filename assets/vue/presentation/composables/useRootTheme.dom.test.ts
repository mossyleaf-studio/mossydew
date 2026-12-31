import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';
import { useRootTheme } from './useRootTheme.ts';
import { useTheme } from '../../application/useTheme.ts';
import { fakeServer } from '../../application/fakeServer.ts';
import { THEMES, themeNamed } from '../../domain/settings/theme.ts';

const SAVE = 'PATCH /api/me/settings';
const root = document.documentElement;
const shown = () => [root.style.getPropertyValue('--theme-background'), root.style.getPropertyValue('color-scheme'), root.dataset['design']];

describe('useRootTheme', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('writes a change at once, not on load, and goes back when the save fails', async () => {
        const server = fakeServer();
        const scope = effectScope();
        const { choose, chooseDesign } = scope.run(() => {
            const appearance = useTheme();
            useRootTheme(appearance.theme, appearance.design);
            return appearance;
        })!;
        expect(shown()).toEqual(['', '', undefined]);

        const night = themeNamed('night')!;
        const theme = choose(night);
        await nextTick();
        expect(shown()).toEqual([night.background, 'dark', undefined]);
        const call = await server.next(SAVE);
        expect(call.body).toEqual({ theme: { background: night.background, accent: night.accent } });
        call.answer(500);
        await expect(theme).rejects.toThrow();
        await nextTick();
        expect(shown()).toEqual([THEMES[0].background, 'light', undefined]);

        const design = chooseDesign('cozy');
        await nextTick();
        expect(root.dataset['design']).toBe('cozy');
        (await server.next(SAVE)).answer(500);
        await expect(design).rejects.toThrow();
        await nextTick();
        expect(root.dataset['design']).toBeUndefined();
        scope.stop();
    });
});
