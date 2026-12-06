import { expect, test } from '@playwright/test';
import { row, signInWithAccount, unique } from './support/session.js';

test.use({ viewport: { width: 820, height: 1180 } });

test('ADHD mode shows a fresh start instead of an empty streak', async ({ page }) => {
    const account = unique('rest').replace(' ', '-');
    await page.goto('/login');
    await signInWithAccount(page, account, { email: `${account}@mossyleaf.test`, name: 'Ada' });
    await page.waitForURL('/');
    const streak = page.locator('.shell__rail [data-test=streak]');
    await expect(streak).toContainText('no streak');
    await expect(streak).toHaveClass(/player-progress__streak--cold/);

    await page.goto('/settings');
    const saved = page.waitForResponse((response) => response.url().endsWith('/api/me/adhd-mode'));
    await page.getByRole('switch', { name: 'ADHD mode' }).click();
    await saved;
    await page.goto('/');
    await expect(streak).toContainText('Fresh start today');
    await expect(streak).not.toHaveClass(/player-progress__streak--cold/);

    await page.goto('/stats');
    await expect(page.locator('.stat-tile').filter({ has: page.getByText('Streak', { exact: true }) })).toContainText('Fresh start');

    await page.goto('/');
    const task = unique('Water the moss');
    await page.getByLabel('New task').fill(task);
    await page.getByLabel('New task').press('Enter');
    await row(page, task).getByRole('checkbox', { name: `Complete “${task}”` }).click();
    await expect(streak).toContainText('1 day');
});
