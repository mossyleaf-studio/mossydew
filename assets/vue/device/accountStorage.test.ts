import { describe, expect, it } from 'vitest';
import { claimStorage, forgetAccount, isOwner } from './accountStorage.ts';

function memory(initial: Record<string, string>) {
    const data = new Map(Object.entries(initial));
    return {
        get length() { return data.size; },
        key: (index: number) => [...data.keys()][index] ?? null,
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => data.set(key, value),
        removeItem: (key: string) => data.delete(key),
        keys: () => [...data.keys()].sort(),
    };
}

const device = (extra: Record<string, string> = {}) => memory({ 'mossydew.sound': 'on', 'mossydew.projectsFolded': 'on', 'mossydew.focus': '{}', 'mossydew.collapsed': '[]', 'other': '1', ...extra });

describe('accountStorage', () => {
    it('forgets everything of the account but the device preferences', () => {
        const storage = device({ 'mossydew.owner': 'a', 'mossydew.nextUp': '{}', 'mossydew.dayBudget': '2026-01-01' });
        forgetAccount(storage);
        expect(storage.keys()).toEqual(['mossydew.projectsFolded', 'mossydew.sound', 'other']);
        expect(isOwner(storage, 'a')).toBe(false);
    });

    it('keeps the keys of the same owner, or of a device without one', () => {
        for (const storage of [device(), device({ 'mossydew.owner': 'a' })]) {
            claimStorage(storage, 'a');
            expect(storage.getItem('mossydew.focus')).toBe('{}');
            expect(isOwner(storage, 'a')).toBe(true);
        }
    });

    it('forgets the previous owner’s keys when another one arrives', () => {
        const storage = device({ 'mossydew.owner': 'a' });
        claimStorage(storage, 'b');
        expect(storage.getItem('mossydew.focus')).toBeNull();
        expect(storage.getItem('mossydew.sound')).toBe('on');
        expect(isOwner(storage, 'b')).toBe(true);
    });
});
