import { format } from 'node:util';
import { beforeAll, beforeEach, vi } from 'vitest';

vi.restoreAllMocks();

const printed = [];

for (const level of ['warn', 'error']) {
    console[level] = (...args) => printed.push(`console.${level}: ${format(...args)}`);
}

function failOnPrinted() {
    const messages = printed.splice(0);
    if (messages.length > 0) throw new Error(messages.join('\n'));
}

beforeEach(() => failOnPrinted);
beforeAll(() => failOnPrinted);
