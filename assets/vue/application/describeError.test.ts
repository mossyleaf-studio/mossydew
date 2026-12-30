import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../infrastructure/apiShapes.ts';
import { describeError, fieldErrors } from './describeError.ts';

vi.mock('../i18n/index.ts', () => ({ t: (key: string) => `translated ${key}` }));

describe('describeError', () => {
    it('writes the two texts of the front', () => {
        expect(describeError(new ApiError(undefined, 0))).toBe('translated common.unreachable');
        expect(describeError(new ApiError(undefined, 502))).toBe('translated common.error');
    });

    it('shows the text of the server, or of any other error, as it is', () => {
        expect(describeError(new ApiError('Name taken', 409))).toBe('Name taken');
        expect(describeError(new Error('Refused'))).toBe('Refused');
    });

    it('gives the field errors, or null without any', () => {
        expect(fieldErrors(new ApiError('Invalid', 422, [{ propertyPath: 'name', title: 'Too long' }]))).toEqual({ name: 'Too long' });
        expect(fieldErrors(new ApiError('Invalid', 422))).toBeNull();
        expect(fieldErrors(new Error('Refused'))).toBeNull();
    });
});
