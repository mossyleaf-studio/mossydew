import { expect, test } from './support/test.js';
import { freshAccount } from './support/adhd.js';

test('a token is shown once and revoked from Settings', async ({ page }) => {
    await freshAccount(page);
    await page.goto('/settings');

    await page.getByLabel('App name').fill('MossyTrunk');
    await page.getByRole('button', { name: 'Add a token' }).click();
    const secret = await page.locator('.api-tokens__secret code').innerText();
    expect(secret).toMatch(/^mdp_[0-9a-f]{48}$/);

    await page.reload();
    await expect(page.locator('.api-tokens__name')).toHaveText('MossyTrunk');
    await expect(page.locator('.api-tokens__secret')).toHaveCount(0);
    await expect(page.locator('.api-tokens__used')).toHaveText('Never used');

    await page.getByRole('button', { name: 'Revoke the token of MossyTrunk' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
    await expect(page.locator('.api-tokens__item')).toHaveCount(0);
});

test('the token dates follow the time zone saved in Settings, without a reload', async ({ page }) => {
    await freshAccount(page);
    expect((await page.request.patch('/api/me/settings', { data: { timezone: 'Pacific/Kiritimati' } })).ok()).toBeTruthy();
    await page.goto('/settings');
    await page.getByLabel('App name').fill('MossyTrunk');
    await page.getByRole('button', { name: 'Add a token' }).click();
    const since = page.locator('.api-tokens__item .api-tokens__since');
    const before = await since.innerText();

    await page.getByRole('combobox').filter({ hasText: 'Pacific/Kiritimati' }).click();
    await page.getByRole('option', { name: 'Pacific/Pago Pago' }).click();

    await expect(since).not.toHaveText(before);
});
