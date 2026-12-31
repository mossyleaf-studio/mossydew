import { expect, test } from './support/test.js';
import { freshAccount } from './support/adhd.js';

const heading = (page) => page.getByRole('heading', { level: 1, name: 'What\'s new', exact: true });

test.beforeEach(async ({ page }) => {
    await freshAccount(page);
});

test('the releases are read from Settings, the newest one open', async ({ page }) => {
    await page.goto('/settings');
    await page.locator('.shell__main').getByRole('link', { name: 'What\'s new' }).click();
    await expect(page).toHaveURL(/\/settings\/changelog$/);
    await expect(heading(page)).toBeVisible();

    const newest = page.getByRole('button', { name: /v2030\.01\.15\.0900/ });
    await expect(newest).toHaveAttribute('aria-expanded', 'true');
    await expect(newest).toContainText('2030');
    await expect(page.getByRole('button', { name: /v2030\.01\.08\.1000/ })).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('heading', { level: 3, name: 'Features' })).toBeVisible();

    const link = page.getByRole('link', { name: 'Open pull request #12' });
    await expect(link).toHaveAttribute('href', 'https://github.com/mossyleaf-studio/mossydew/pull/12');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener');

    const chores = page.getByRole('button', { name: 'Chores' });
    await expect(page.getByText('Tidy the fixtures')).toBeHidden();
    await chores.focus();
    await page.keyboard.press('Enter');
    await expect(chores).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('Tidy the fixtures')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(page.getByText('Tidy the fixtures')).toBeHidden();
});

for (const [answer, text] of [
    [{ available: false, releases: [] }, 'The patch notes are unavailable for now.'],
    [{ available: true, releases: [] }, 'No release published yet.'],
]) {
    test(`an answer without releases says "${text}"`, async ({ page }) => {
        await page.route('**/api/changelog', (route) => route.fulfill({ json: answer }));
        await page.goto('/settings/changelog');
        await expect(page.locator('.shell__main').getByText(text)).toBeVisible();
        await expect(page.locator('.fold')).toHaveCount(0);
    });
}

test('notes show as text, never as markup', async ({ page }) => {
    const subject = '<img src=x> and [a link](https://example.test)';
    const sections = [{ title: '', items: [{ scope: null, subject, pullRequest: null }] }];
    await page.route('**/api/changelog', (route) => route.fulfill({ json: { available: true, releases: [{ tag: 'v1', publishedAt: '2030-01-15T09:00:00Z', sections }] } }));
    await page.goto('/settings/changelog');
    await expect(page.getByText(subject)).toBeVisible();
    await expect(page.locator('.fold img')).toHaveCount(0);
    await expect(page.locator('.fold a')).toHaveCount(0);
});
