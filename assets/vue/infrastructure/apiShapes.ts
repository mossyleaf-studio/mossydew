interface Violation {
    propertyPath: string;
    title?: string;
    message?: string;
}

export interface Problem {
    detail?: string;
    title?: string;
    violations?: Violation[];
}

export interface Target<T> {
    value: T;
}

export interface Changed {
    data: unknown;
    refreshed?: Record<string, unknown>;
}

export type Write = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type ErrorCode = 'common.unreachable' | 'common.error';

export class ApiError extends Error {
    status: number;
    violations: Violation[];
    code: ErrorCode | undefined;

    constructor(message: string | null | undefined, status: number, violations: Violation[] = []) {
        super(message ?? '');
        if (message == null) this.code = status ? 'common.error' : 'common.unreachable';
        this.status = status;
        this.violations = violations;
    }

    get fieldErrors() {
        return Object.fromEntries(this.violations.map((v) => [v.propertyPath, v.title ?? v.message]));
    }
}
