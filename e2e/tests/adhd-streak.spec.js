import { expect, test } from '@playwright/test';
import { row, signInWithAccount, unique } from './support/session.js';
import { seedCardFirst } from './support/adhd.js';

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

    await page.context().addCookies([{ name: 'locale', value: 'fr', url: page.url() }]);
    await page.reload();
    const tile = page.locator('.stat-tile').filter({ hasText: 'Nouveau départ' });
    await expect(tile).toBeVisible();
    const [box, value] = await Promise.all([tile.boundingBox(), tile.locator('.stat-tile__value').evaluate((node) => node.scrollWidth - node.clientWidth)]);
    expect(value).toBeLessThanOrEqual(0);
    expect(box.width).toBeLessThan(160);
    await page.goto('/');
    await expect(streak).toContainText('Nouveau départ aujourd’hui');
    const [railBox, streakBox] = await Promise.all([page.locator('.shell__rail').boundingBox(), streak.boundingBox()]);
    expect(streakBox.x + streakBox.width).toBeLessThanOrEqual(railBox.x + railBox.width);
    expect(await streak.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
    await page.context().addCookies([{ name: 'locale', value: 'en', url: page.url() }]);

    await seedCardFirst(page);
    await page.goto('/');
    const task = unique('Water the moss');
    await page.getByLabel('New task').fill(task);
    await page.getByLabel('New task').press('Enter');
    await row(page, task).getByRole('checkbox', { name: `Complete “${task}”` }).click();
    await expect(streak).toContainText('1 day');
});
