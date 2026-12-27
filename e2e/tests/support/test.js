import { expect, test as base } from '@playwright/test';
import { watchFocus } from './focus.js';

export async function returnToStartingState(playwright, baseURL) {
    const api = await playwright.request.newContext({ baseURL });
    const response = await api.post('/login/e2e/rollback', { maxRedirects: 0 });
    await api.dispose();
    if (response.status() !== 204) {
        throw new Error(`Returning the database to its starting state (POST /login/e2e/rollback) answered ${response.status()}`);
    }
}

export const test = base.extend({
    startingState: [
        async ({ playwright, baseURL }, use) => {
            await returnToStartingState(playwright, baseURL);
            await use();
        },
        { auto: true },
    ],
    context: async ({ context }, use) => {
        const focus = await watchFocus(context);
        await use(context);
        await focus.expectKept();
    },
});

export { expect };
