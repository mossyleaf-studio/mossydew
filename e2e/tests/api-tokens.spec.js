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
