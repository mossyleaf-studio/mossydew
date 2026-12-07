import { expect } from '@playwright/test';

export const DEMO = { account: 'demo' };

export async function signInWithAccount(page, account, claims = null) {
    await page.locator('input[name="username"]').fill(account);
    if (claims) await page.locator('textarea[name="claims"]').fill(JSON.stringify(claims));
    await page.getByRole('button', { name: 'Sign-in' }).click();
}

export async function signInFast(page, account, claims = {}) {
    const response = await page.request.post('/login/e2e', { data: { account, ...claims } });
    expect(response.ok()).toBeTruthy();
    await page.goto('/');
}

export async function signIn(page, account = DEMO) {
    await signInFast(page, account.account);
}

export const unique = (label) => `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function row(page, title) {
    return page.locator('.shell__main .task-row', { hasText: title });
}
