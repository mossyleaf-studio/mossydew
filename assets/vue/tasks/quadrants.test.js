import { describe, expect, it } from 'vitest';
import { quadrantFor } from './quadrants.js';

describe('quadrantFor', () => {
    it('maps the two answers to the matrix', () => {
        expect(quadrantFor(true, true)).toBe('do_first');
        expect(quadrantFor(true, false)).toBe('schedule');
        expect(quadrantFor(false, true)).toBe('delegate');
        expect(quadrantFor(false, false)).toBe('eliminate');
    });
});
