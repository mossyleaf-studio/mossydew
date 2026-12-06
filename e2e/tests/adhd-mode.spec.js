import { expect, test } from '@playwright/test';
import { signInWithAccount, unique } from './support/session.js';

test('ADHD mode is off until switched on in Settings and stays as chosen after a reload', async ({ page }) => {
    const account = unique('adhd').replace(' ', '-');
    await page.goto('/login');
    await signInWithAccount(page, account, { email: `${account}@mossyleaf.test`, name: 'Ada' });
    await page.waitForURL('/');

    const html = page.locator('html');
    await expect(html).not.toHaveAttribute('data-adhd');

    await page.goto('/settings');
    const toggle = page.getByRole('switch', { name: 'ADHD mode' });
    await expect(toggle).not.toBeChecked();

    const savedOn = page.waitForResponse((response) => response.url().endsWith('/api/me/adhd-mode'));
    await toggle.click();
    await expect(toggle).toBeChecked();
    await savedOn;
    await expect(html).toHaveAttribute('data-adhd', 'on');

    await page.reload();
    await expect(toggle).toBeChecked();
    await expect(html).toHaveAttribute('data-adhd', 'on');

    const savedOff = page.waitForResponse((response) => response.url().endsWith('/api/me/adhd-mode'));
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await savedOff;
    await expect(html).not.toHaveAttribute('data-adhd');

    await page.reload();
    await expect(toggle).not.toBeChecked();
    await expect(html).not.toHaveAttribute('data-adhd');
});
