import { expect, test } from './support/test.js';
import { freshAccount, switchAdhdOn } from './support/adhd.js';

const failed = (page) => page.getByRole('alert').filter({ has: page.getByRole('button', { name: 'Try again' }) });
const retry = (page) => page.getByRole('button', { name: 'Try again' });
const main = (page) => page.locator('.shell__main');
const down = (route) => route.abort();

async function visit(page, path) {
    await page.evaluate((url) => {
        window.history.pushState({}, '', url);
        window.dispatchEvent(new PopStateEvent('popstate'));
    }, path);
}

const withoutPreload = (page) => page.addInitScript(() => {
    document.addEventListener('readystatechange', () => document.getElementById('app-preload')?.remove());
});

test.beforeEach(async ({ page }) => {
    await freshAccount(page);
});

for (const [path, url] of [
    ['/', '/api/tasks/today'],
    ['/done', '/api/tasks/done'],
    ['/friends', '/api/friends'],
    ['/greenhouse', '/api/greenhouse'],
    ['/mysteries', '/api/mystery'],
    ['/matrix', '/api/matrix'],
    ['/inbox', '/api/tasks/inbox'],
    ['/inbox/sort', '/api/tasks/inbox'],
    ['/all', '/api/matrix'],
    ['/herbarium', '/api/herbarium'],
    ['/stats', '/api/stats'],
    ['/achievements', '/api/achievements'],
    ['/settings', '/api/tokens'],
]) {
    test(`${path} says it could not load, then loads when tried again`, async ({ page }) => {
        await page.goto('/upcoming');
        await expect(page.locator('.upcoming__day')).toHaveCount(7);
        await page.route(`**${url}`, down);
        await visit(page, path);

        await expect(failed(page)).toHaveCount(1);
        await expect(failed(page)).toContainText('could not be reached');
        await expect(main(page).locator('.empty-state')).toHaveCount(1);

        await retry(page).focus();
        await page.keyboard.press('Enter');
        await expect(retry(page)).not.toHaveAttribute('aria-busy');
        await expect(retry(page)).toBeFocused();

        await page.unroute(`**${url}`);
        await retry(page).click();
        await expect(retry(page)).toHaveCount(0);
    });
}

test('projects, player and page all failing show one message that reloads them all', async ({ page }) => {
    await withoutPreload(page);
    for (const url of ['projects', 'player', 'stats']) await page.route(`**/api/${url}`, down);
    await page.goto('/upcoming');
    await expect(page.locator('.upcoming__day')).toHaveCount(7);
    await visit(page, '/stats');
    await expect(failed(page)).toContainText('This page could not be loaded');
    await expect(failed(page)).toHaveCount(1);
    await expect(retry(page)).toHaveCount(1);
    await expect(page.getByText('Group tasks by theme')).toHaveCount(0);

    await page.unrouteAll();
    await retry(page).click();
    await expect(retry(page)).toHaveCount(0);
    await expect(main(page).locator('.stats__tiles')).toBeVisible();
    await expect(page.getByText('Group tasks by theme').first()).toBeVisible();
});

test('a failed suggestion does not claim there is nothing left to pick', async ({ page }) => {
    await switchAdhdOn(page);
    await page.route('**/api/matrix', down);
    await visit(page, '/');
    await expect(failed(page)).toContainText('The suggestion could not be loaded');
    await expect(main(page).locator('.empty-state')).toHaveCount(1);

    await page.unroute('**/api/matrix');
    await retry(page).click();
    await expect(retry(page)).toHaveCount(0);
});

test('a cut invitation link says so in words and leads back to friends', async ({ page }) => {
    await page.goto('/friends/join/abc123');
    await expect(main(page)).toContainText('incomplete or mistyped');
    await expect(main(page).getByRole('link', { name: 'Back to friends' })).toBeVisible();
});

test('the message fits narrow screens in both designs and languages', async ({ page }) => {
    for (const [design, language] of [['classic', 'en'], ['cozy', 'fr']]) {
        expect((await page.request.patch('/api/me/settings', { data: { design, language } })).ok()).toBeTruthy();
        for (const width of [320, 390]) {
            await page.unrouteAll();
            await page.setViewportSize({ width, height: 800 });
            await page.goto('/upcoming');
            await expect(page.locator('.upcoming__day')).toHaveCount(7);
            await page.route('**/api/stats', down);
            await visit(page, '/stats');
            await expect(main(page).getByRole('alert')).toBeVisible();
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        }
    }
});

test('/projects says it could not load instead of claiming there are no projects', async ({ page }) => {
    await withoutPreload(page);
    await page.route('**/api/projects', down);
    await page.goto('/upcoming');
    await expect(page.locator('.upcoming__day')).toHaveCount(7);
    await visit(page, '/projects');
    await expect(failed(page)).toHaveCount(1);
    await expect(main(page).locator('.empty-state')).toHaveCount(1);

    await page.unroute('**/api/projects');
    await retry(page).click();
    await expect(retry(page)).toHaveCount(0);
    await expect(main(page)).toContainText('No projects yet');
});
