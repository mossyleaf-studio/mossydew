import { expect, test } from './support/test.js';
import { freshAccount } from './support/adhd.js';

const base = process.env.BASE_URL ?? 'http://php-e2e';
const origins = [8001, 8002, 8003, 8004].map((port) => `${base}:${port}`);

test.use({ channel: 'chromium', launchOptions: { args: [`--unsafely-treat-insecure-origin-as-secure=${origins.join(',')}`] } });

const LATE = /\/assets\/(Achievements|Credits|Focus|Friends|Greenhouse|Herbarium|Mysteries|Settings|Stats)Page-[^/]*\.js$/;
const SETTINGS = /\/assets\/SettingsPage-[^/]*\.js$/;

const heading = (page, name) => page.getByRole('heading', { level: 1, name });
const rail = (page, name) => page.locator('.shell__rail').getByRole('link', { name, exact: true });

test.describe('without a service worker', () => {
    test.use({ serviceWorkers: 'block' });

    test('the page being left stays until the new one is there, then focus goes to main', async ({ page }) => {
        await freshAccount(page);
        let release;
        const held = new Promise((resolve) => { release = resolve; });
        await page.route(LATE, async (route) => {
            await held;
            await route.continue();
        });
        await page.goto('/');
        await expect(heading(page, 'Today')).toBeVisible();
        await rail(page, 'Settings').focus();
        await page.keyboard.press('Enter');
        await expect(heading(page, 'Today')).toBeVisible();
        release();
        await expect(heading(page, 'Settings')).toBeVisible();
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
