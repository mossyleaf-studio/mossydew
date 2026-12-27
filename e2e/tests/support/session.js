import { expect } from '@playwright/test';

export const DEMO = { account: 'demo' };

export async function signInWithAccount(page, account, claims = null) {
    await page.locator('input[name="username"]').fill(account);
    if (claims) await page.locator('textarea[name="claims"]').fill(JSON.stringify(claims));
    await page.getByRole('button', { name: 'Sign-in' }).click();
}

export async function authenticate(page, account, claims = {}) {
    const response = await page.request.post('/login/e2e', { data: { account, ...claims } });
    expect(response.ok()).toBeTruthy();
}

export async function signInFast(page, account, claims = {}) {
    await authenticate(page, account, claims);
    await page.goto('/');
}

export async function signIn(page, account = DEMO) {
    await signInFast(page, account.account);
}

export const unique = (label) => `${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function written(page, path, count = 1) {
    let left = count;
    return page.waitForResponse((response) => response.request().method() !== 'GET' && new URL(response.url()).pathname.endsWith(path) && --left === 0);
}

export const holdToasts = (page) => page.evaluate(() => window.dispatchEvent(new Event('blur')));

export function row(page, title) {
    return page.locator('.shell__main .task-row', { hasText: title });
}
