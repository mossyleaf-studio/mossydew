import { expect, test as base } from '@playwright/test';
import { watchFocus } from './focus.js';

export const test = base.extend({
    context: async ({ context }, use) => {
        const focus = await watchFocus(context);
        await use(context);
        await focus.expectKept();
    },
});

export { expect };
