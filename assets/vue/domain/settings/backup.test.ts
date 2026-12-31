import { describe, expect, it } from 'vitest';
import { readBackup, tooLarge } from './backup.ts';

const LIMIT = 16 * 1024 * 1024;
const EMPTY = JSON.stringify({ task: '' }).length;

describe('backup', () => {
    it('keeps only the three parts, with or without the data wrapper', () => {
        const parts = { task: 1, project: 2, boards: 3 };

        expect(readBackup(JSON.stringify({ ...parts, note: 4 }))).toEqual(parts);
        expect(readBackup(JSON.stringify({ data: { ...parts, note: 4 } }))).toEqual(parts);
    });

    it.each(['', 'null', 'not json'])('reads no backup in %j', (text) => {
        expect(readBackup(text)).toBeNull();
    });

    it('limits what is sent, in bytes', () => {
        expect(tooLarge({ task: 'a'.repeat(LIMIT - EMPTY) })).toBe(false);
        expect(tooLarge({ task: 'a'.repeat(LIMIT - EMPTY + 1) })).toBe(true);
        expect(tooLarge({ task: 'é'.repeat(LIMIT / 2) })).toBe(true);
    });
});
