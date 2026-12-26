import { expect, test } from './support/test.js';
import { row, signIn, unique } from './support/session.js';
import { freshAccount } from './support/adhd.js';

test('the tab bar navigates on a phone', async ({ page }) => {
    await signIn(page);
    await expect(page.locator('.shell__strip .player-progress')).toBeVisible();
    await expect(page.locator('.shell__tabs .shell__tab')).toHaveText(['Today', 'Inbox', 'Tasks', 'Garden', 'Menu']);
    await page.locator('.shell__tabs').getByRole('link', { name: 'Tasks', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Matrix' })).toBeVisible();
    await expect(page.locator('.shell__tabs').getByRole('link', { name: 'Tasks', exact: true })).toHaveClass(/shell__tab--active/);
    await page.getByRole('navigation', { name: 'Task views' }).getByRole('link', { name: 'Upcoming', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Upcoming' })).toBeVisible();
    await expect(page.locator('.shell__tabs').getByRole('link', { name: 'Tasks', exact: true })).toHaveClass(/shell__tab--active/);
    await page.locator('.shell__tabs').getByRole('link', { name: 'Inbox' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Inbox' })).toBeVisible();
    await page.locator('.shell__tabs').getByRole('button', { name: 'Menu' }).click();
    const menu = page.getByRole('dialog', { name: 'Menu' });
    await menu.getByRole('link', { name: 'All projects' }).click();
    await expect(menu).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
});

test('the completion burst stays on screen above the phone strip', async ({ page }) => {
    await page.clock.install();
    await freshAccount(page);
    const title = unique('Sow the cress');
    const created = await page.request.post('/api/tasks', { data: { title, plan: 'today', quadrant: 'schedule' } });
    expect(created.ok()).toBeTruthy();
    await page.reload();
    const checkbox = row(page, title).getByRole('checkbox', { name: `Complete “${title}”` });
    await expect(checkbox).toBeVisible();
    await page.clock.pauseAt(Date.now() + 60_000);
    await checkbox.click();
    const burst = page.locator('.shell__strip .player-progress__burst').first();
    await expect(burst.getByTestId('dew-burst')).toBeVisible();
    expect((await burst.boundingBox()).y).toBeGreaterThanOrEqual(0);
});

test('the greenhouse opens from the Garden tab and fits a phone', async ({ page }) => {
    await signIn(page);
    await page.locator('.shell__tabs').getByRole('link', { name: 'Garden' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Greenhouse' })).toBeVisible();
    await expect(page.locator('.shell__tabs').getByRole('link', { name: 'Garden' })).toHaveClass(/shell__tab--active/);
    await expect(page.locator('.pots')).toBeVisible();
    await expect(page.locator('.facilities')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBeTruthy();
});

test('Progress lives in the menu on a phone', async ({ page }) => {
    await signIn(page);
    await page.goto('/stats');
    await expect(page.getByRole('heading', { level: 1, name: 'Statistics' })).toBeVisible();
    const tabs = page.locator('.shell__tabs');
    await expect(tabs.getByRole('button', { name: 'Menu' })).toHaveClass(/shell__tab--active/);
    await expect(tabs.getByRole('link', { name: 'Garden' })).not.toHaveClass(/shell__tab--active/);
    await tabs.getByRole('button', { name: 'Menu' }).click();
    const menu = page.getByRole('dialog', { name: 'Menu' });
    await expect(menu.getByTestId('nav-entry')).toHaveText(['Today', 'Inbox', 'Tasks', 'Garden', 'Progress', 'Friends', 'Settings']);
    await expect(menu.locator('.nav-menu__link--active')).toHaveText(['Progress']);
});
