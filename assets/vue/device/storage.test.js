import { afterEach, describe, expect, it, vi } from 'vitest';
import { withStorage } from './storage.js';

describe('withStorage', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('hands over the storage', () => {
        const storage = {};
        vi.stubGlobal('window', { localStorage: storage });

        expect(withStorage((handed) => handed)).toBe(storage);
    });

    it('returns the fallback when the storage is refused', () => {
        vi.stubGlobal('window', { get localStorage() { throw new Error('refused'); } });

        expect(withStorage(() => true, false)).toBe(false);
    });
});
