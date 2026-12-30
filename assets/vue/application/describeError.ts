import { ApiError } from '../infrastructure/apiShapes.ts';
import { t } from '../i18n/index.ts';

export function describeError(error: unknown): string {
    return error instanceof ApiError && error.code ? t(error.code) : (error as Error).message;
}

export function fieldErrors(error: unknown) {
    return error instanceof ApiError && error.violations.length ? error.fieldErrors : null;
}
