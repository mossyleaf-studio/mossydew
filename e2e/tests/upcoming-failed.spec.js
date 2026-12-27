import { expect, test } from './support/test.js';
import { freshAccount } from './support/adhd.js';

const UNREACHABLE = 'Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.';
const WEEKS = '**/api/tasks/upcoming*';

const days = (page) => page.locator('.upcoming__day');
const next = (page) => page.getByRole('button', { name: 'Semaine suivante' });
const previous = (page) => page.getByRole('button', { name: 'Semaine précédente' });
const retry = (page) => page.getByRole('button', { name: 'Réessayer' });

async function frenchAccount(page) {
    await freshAccount(page);
    expect((await page.request.patch('/api/me/settings', { data: { language: 'fr' } })).ok()).toBeTruthy();
}

test('a week that fails to load says so, and trying again loads that week', async ({ page }) => {
    await frenchAccount(page);
    await page.goto('/upcoming');
    await expect(days(page)).toHaveCount(7);

    await page.route(WEEKS, (route) => route.abort());
    await next(page).click();
    const alert = page.getByRole('alert').filter({ has: retry(page) });
    await expect(alert).toContainText('Cette semaine n’a pas pu être chargée');
    await expect(alert).toContainText(UNREACHABLE);
    await expect(days(page)).toHaveCount(0);

    await retry(page).focus();
    await page.keyboard.press('Enter');
    await expect(retry(page)).not.toHaveAttribute('aria-busy');
    await expect(retry(page)).toBeFocused();

    const failed = new URL(page.url()).searchParams.get('from');
    await page.unroute(WEEKS);
    const loaded = page.waitForResponse((response) => response.url().endsWith(`/api/tasks/upcoming?from=${failed}`));
    await retry(page).click();
    expect((await loaded).ok()).toBeTruthy();
    await expect(days(page)).toHaveCount(7);
    await expect(alert).toHaveCount(0);

    await page.route(WEEKS, (route) => route.abort());
    await previous(page).click();
    await expect(days(page)).toHaveCount(7);
    await expect(retry(page)).toHaveCount(0);
});

test('a first load answered by a server error offers to try again', async ({ page }) => {
    await frenchAccount(page);
    await page.route(WEEKS, (route) => route.fulfill({ status: 500, json: { detail: 'Panne de mousse' } }));
    await page.goto('/upcoming?from=2099-12-31');
    await expect(page.getByRole('alert').filter({ hasText: 'Panne de mousse' })).toBeVisible();
    await expect(next(page)).toBeDisabled();
    await expect(previous(page)).toBeEnabled();

    await page.unroute(WEEKS);
    await retry(page).click();
    await expect(days(page)).not.toHaveCount(0);
    await expect(retry(page)).toHaveCount(0);

    await page.goto('/upcoming?from=');
    await expect(days(page)).toHaveCount(7);
});

test('the failed week fits narrow screens and leaves the arrows in place in both designs', async ({ page }) => {
    await frenchAccount(page);
    for (const design of ['classic', 'cozy']) {
        expect((await page.request.patch('/api/me/settings', { data: { design } })).ok()).toBeTruthy();
        for (const width of [320, 390, 800]) {
            await page.unroute(WEEKS);
            await page.setViewportSize({ width, height: 800 });
            await page.goto('/upcoming');
            await expect(days(page)).toHaveCount(7);
            const places = async () => [await previous(page).boundingBox(), await next(page).boundingBox()].map(({ x, y }) => [x, y]);
            const before = await places();

            await page.route(WEEKS, (route) => route.abort());
            await next(page).click();
            await expect(retry(page)).toBeVisible();
            expect(await places()).toEqual(before);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
            await next(page).focus();
            await page.keyboard.press('Tab');
            await expect(retry(page)).toBeFocused();
        }
    }
});
