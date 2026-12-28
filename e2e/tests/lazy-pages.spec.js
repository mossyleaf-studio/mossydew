import { expect, test } from './support/test.js';
import { freshAccount } from './support/adhd.js';

const base = process.env.BASE_URL ?? 'http://php-e2e';
const origins = [8001, 8002, 8003, 8004].map((port) => `${base}:${port}`);

test.use({ channel: 'chromium', launchOptions: { args: [`--unsafely-treat-insecure-origin-as-secure=${origins.join(',')}`] } });

const CREDITS = /\/assets\/CreditsPage-[^/]*\.js$/;
const SETTINGS = /\/assets\/SettingsPage-[^/]*\.js$/;

const heading = (page, name) => page.getByRole('heading', { level: 1, name });
const rail = (page, name) => page.locator('.shell__rail').getByRole('link', { name, exact: true });
const failedAlert = (page) => page.getByRole('alert').filter({ hasText: 'This page could not be loaded' });

function countDocuments(page) {
    let count = 0;
    page.on('request', (request) => { count += request.resourceType() === 'document' ? 1 : 0; });
    return () => count;
}

test.describe('without a service worker', () => {
    test.use({ serviceWorkers: 'block' });

    test('the page being left stays until the new one is there, then focus goes to main', async ({ page }) => {
        await freshAccount(page);
        let release;
        const held = new Promise((resolve) => { release = resolve; });
        await page.route(CREDITS, async (route) => {
            await held;
            await route.continue();
        });
        await page.goto('/settings');
        await page.getByRole('link', { name: 'Credits and licences' }).press('Enter');
        await expect(heading(page, 'Settings')).toBeVisible();
        release();
        await expect(heading(page, 'Credits')).toBeVisible();
        await expect(page.locator('#main')).toBeFocused();
    });

    test('a file that stays gone opens the address once, then says so', async ({ page }) => {
        await page.addInitScript(() => { window.requestIdleCallback = () => 0; });
        await freshAccount(page);
        await page.route(SETTINGS, (route) => route.fulfill({ status: 404 }));
        await page.goto('/');
        await expect(heading(page, 'Today')).toBeVisible();
        const documents = countDocuments(page);
        await rail(page, 'Settings').click();
        await expect(failedAlert(page)).toBeVisible();
        expect(documents()).toBe(1);
    });

    test('a page that failed by its address is asked for again when opened', async ({ page }) => {
        await freshAccount(page);
        await page.route(SETTINGS, (route) => route.abort());
        await page.goto('/settings');
        await expect(failedAlert(page)).toBeVisible();
        await page.unroute(SETTINGS);
        await failedAlert(page).getByRole('button', { name: 'Back to today' }).click();
        await rail(page, 'Settings').click();
        await expect(heading(page, 'Settings')).toBeVisible();
    });

    for (const [link, next] of [['Inbox', 'Today'], ['Today', 'Inbox']]) {
        test(`a file that fails after ${link} was chosen instead changes nothing`, async ({ page }) => {
            await page.addInitScript(() => { window.requestIdleCallback = () => 0; });
            await freshAccount(page);
            let fail;
            const held = new Promise((resolve) => { fail = resolve; });
            await page.route(SETTINGS, async (route) => {
                await held;
                await route.abort();
            });
            await page.goto('/');
            await expect(heading(page, 'Today')).toBeVisible();
            const documents = countDocuments(page);
            await rail(page, 'Settings').click();
            await rail(page, link).click();
            await expect(heading(page, link)).toBeVisible();
            const failed = page.waitForEvent('requestfailed');
            fail();
            await failed;
            await rail(page, next).click();
            await expect(heading(page, next)).toBeVisible();
            expect(documents()).toBe(0);
        });
    }

    test('Back to a page whose file is gone opens it in the new version', async ({ page }) => {
        await page.addInitScript(() => { window.requestIdleCallback = () => 0; });
        await freshAccount(page);
        await page.goto('/settings');
        await rail(page, 'Today').click();
        await expect(heading(page, 'Today')).toBeVisible();
        await page.reload();
        await expect(heading(page, 'Today')).toBeVisible();
        let gone = 1;
        await page.route(SETTINGS, (route) => (gone-- > 0 ? route.fulfill({ status: 404 }) : route.continue()));
        await page.goBack();
        await expect(heading(page, 'Settings')).toBeVisible();
        await expect(page).toHaveURL(/\/settings$/);
    });

    test('a file gone after a release opens the address again, once', async ({ page }) => {
        await freshAccount(page);
        let gone = 1;
        await page.route(SETTINGS, (route) => (gone-- > 0 ? route.fulfill({ status: 404 }) : route.continue()));
        await page.addInitScript(() => { window.requestIdleCallback = () => 0; });
        await page.goto('/');
        await rail(page, 'Settings').click();
        await expect(heading(page, 'Settings')).toBeVisible();
    });

    test('a page whose file cannot be had says so, fits a narrow screen and can be tried again', async ({ page }) => {
        await freshAccount(page);
        expect((await page.request.patch('/api/me/settings', { data: { language: 'fr' } })).ok()).toBeTruthy();
        await page.setViewportSize({ width: 360, height: 800 });
        await page.route(SETTINGS, (route) => route.abort());
        await page.goto('/settings');
        const alert = page.getByRole('alert').filter({ hasText: 'Impossible de charger cette page' });
        await expect(alert).toContainText('Impossible de joindre le serveur.');
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
        await expect(alert.getByRole('button', { name: 'Retour à aujourd’hui' })).toBeInViewport({ ratio: 1 });
        await page.unroute(SETTINGS);
        await alert.getByRole('button', { name: 'Réessayer' }).press('Enter');
        await expect(heading(page, 'Réglages')).toBeVisible();
    });

    test('offline before its file arrived, the page stays and a toast says why', async ({ page, context }) => {
        await page.addInitScript(() => { window.requestIdleCallback = () => 0; });
        await freshAccount(page);
        await page.goto('/');
        await expect(heading(page, 'Today')).toBeVisible();
        await context.setOffline(true);
        await rail(page, 'Settings').click();
        await expect(page.getByTestId('toast')).toContainText('The server could not be reached.');
        await expect(heading(page, 'Today')).toBeVisible();
        await context.setOffline(false);
        await rail(page, 'Settings').click();
        await expect(heading(page, 'Settings')).toBeVisible();
    });
});

test('once fetched in advance, a page never opened opens offline, in the tab and by its address', async ({ page, context }) => {
    await freshAccount(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    await page.reload();
    await expect.poll(() => page.evaluate(async () => {
        const urls = [];
        for (const name of await caches.keys()) urls.push(...(await (await caches.open(name)).keys()).map((request) => request.url));
        return ['AchievementsPage', 'CreditsPage', 'FocusPage', 'FriendsPage', 'GreenhousePage', 'HerbariumPage', 'MysteriesPage', 'SettingsPage', 'StatsPage', 'phosphor']
            .filter((file) => !urls.some((url) => url.includes(`/assets/${file}-`)));
    })).toEqual([]);
    await context.setOffline(true);
    await rail(page, 'Settings').click();
    await expect(heading(page, 'Settings')).toBeVisible();
    await page.goto('/credits');
    await expect(heading(page, 'Credits')).toBeVisible();
});
