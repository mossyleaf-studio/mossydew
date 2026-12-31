import { describe, expect, it } from 'vitest';
import { THEMES, isDark, presetOf } from './theme.ts';

describe('theme', () => {
    it('finds each of the five themes by its colours, and no preset for another pair', () => {
        expect(THEMES.map(presetOf)).toEqual(['moss', 'terracotta', 'fjord', 'plum', 'night']);
        expect(presetOf({ background: THEMES[0].background, accent: '#000000' })).toBe('');
    });

    it('holds only Night as dark', () => {
        expect(THEMES.filter(isDark).map((theme) => theme.name)).toEqual(['night']);
    });
});
