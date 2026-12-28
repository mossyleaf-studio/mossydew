import { expect, test } from './support/test.js';
import { freshAccount } from './support/adhd.js';

const MESSAGE = 'Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const fitsWidth = async (page, message) => {
    await expect(message).toBeInViewport({ ratio: 1 });
    expect(await message.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBeTruthy();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
};

test('in French on a narrow screen, a request without an answer says so and keeps what was there', async ({ page }) => {
    await freshAccount(page);
    expect((await page.request.patch('/api/me/settings', { data: { timezone: 'Europe/Paris' } })).ok()).toBeTruthy();
    expect((await page.request.patch('/api/me/settings', { data: { language: 'fr' } })).ok()).toBeTruthy();

    await page.goto('/settings');
    await page.route('**/api/me/settings', (route) => route.abort());
    const zone = page.getByRole('combobox').filter({ hasText: 'Europe/Paris' });
    await zone.click();
    await page.getByRole('option', { name: 'Pacific/Kiritimati' }).click();
    const toast = page.getByTestId('toast').filter({ hasText: MESSAGE });
    await expect(toast).toBeVisible();
    await expect(zone).toBeVisible();
    await fitsWidth(page, toast);

    await page.goto('/inbox');
    await page.route('**/api/tasks/brain-dump', (route) => route.abort());
    await page.getByTestId('brain-dump').tap();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox').fill('Arroser la mousse');
    const save = dialog.locator('button[type="submit"]');
    await save.tap();
    const alert = dialog.getByRole('alert');
    await expect(alert).toHaveText(MESSAGE);
    await expect(dialog.getByRole('textbox')).toHaveValue('Arroser la mousse');
    await fitsWidth(page, alert);

    await page.unroute('**/api/tasks/brain-dump');
    const saved = page.waitForResponse((response) => response.url().endsWith('/api/tasks/brain-dump'));
    await save.tap();
    expect((await saved).ok()).toBeTruthy();
    await expect(dialog.getByRole('textbox')).toHaveCount(0);
});

test('a friend invitation can be accepted again after a request without an answer', async ({ page }) => {
    const invite = 'a'.repeat(48);
    await freshAccount(page);
    await page.route(`**/api/friends/invites/${invite}`, (route) => route.fulfill({ json: { inviter: 'Mousse' } }));
    await page.route(`**/api/friends/invites/${invite}/accept`, (route) => route.abort());
    await page.goto(`/friends/join/${invite}`);
    const accept = page.getByRole('button', { name: 'Accept' });
    await accept.tap();
    await expect(page.getByTestId('toast')).toContainText('The server could not be reached.');
    await expect(accept).toBeVisible();
});
