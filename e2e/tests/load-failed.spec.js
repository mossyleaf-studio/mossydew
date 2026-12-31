import { expect, test } from './support/test.js';
import { freshAccount, seedTask, switchAdhdOn } from './support/adhd.js';
import { row, unique } from './support/session.js';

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
    ['/settings/changelog', '/api/changelog'],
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

async function newProjectId(page) {
    const response = await page.request.post('/api/projects', { data: { name: 'Rockery', color: 'moss' } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id;
}

async function start(page) {
    await page.goto('/upcoming');
    await expect(page.locator('.upcoming__day')).toHaveCount(7);
}

test('an unavailable project offers to try again', async ({ page }) => {
    await start(page);
    const id = await newProjectId(page);
    await page.route('**/api/projects**', down);
    await visit(page, `/projects/${id}`);
    await expect(failed(page)).toContainText('Project not available');

    await page.unrouteAll();
    await retry(page).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Rockery' })).toBeVisible();
});

test('the message leaves when the focus refresh brings the data, and content already seen stays', async ({ page }) => {
    await start(page);
    await page.route('**/api/stats', down);
    await visit(page, '/stats');
    await expect(retry(page)).toBeVisible();
    await page.unroute('**/api/stats');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(retry(page)).toHaveCount(0);
    await expect(main(page).locator('.stats__tiles')).toBeVisible();

    await visit(page, '/upcoming');
    await expect(page.locator('.upcoming__day')).toHaveCount(7);
    await page.route('**/api/stats', down);
    await visit(page, '/stats');
    await expect(main(page).locator('.stats__tiles')).toBeVisible();
    await expect(retry(page)).toHaveCount(0);
});

test('without the projects, tasks still show, can be added and completed, and none is called Inbox by mistake', async ({ page }) => {
    await switchAdhdOn(page);
    await withoutPreload(page);
    await start(page);
    const projectId = await newProjectId(page);
    const planted = unique('Planted');
    const id = await seedTask(page, planted, { projectId });
    await page.route('**/api/projects', down);
    await page.route('**/api/player', down);
    await page.reload();
    await visit(page, `/focus/${id}`);
    await expect(main(page)).toContainText('Another project');
    await expect(failed(page)).toHaveCount(1);
    await expect(retry(page)).toHaveCount(1);
    await visit(page, '/all');
    await expect(row(page, planted)).toBeVisible();

    await visit(page, '/inbox');
    const added = unique('Added');
    await page.getByLabel('New task').fill(added);
    await page.getByLabel('New task').press('Enter');
    await expect(row(page, added)).toBeVisible();
    const completed = page.waitForResponse((response) => response.url().endsWith('/complete') && response.ok());
    await page.getByRole('checkbox', { name: `Complete “${added}”` }).click();
    await completed;
});

test('older days that fail to load keep the days shown and the button', async ({ page }) => {
    await withoutPreload(page);
    await start(page);
    const title = unique('Weeded');
    const id = await seedTask(page, title);
    await page.route(/\/api\/tasks\/done$/, async (route) => {
        const view = await (await route.fetch()).json();
        await route.fulfill({ json: { ...view, days: [{ date: '2026-01-02', tasks: [await (await page.request.get(`/api/tasks/${id}`)).json()] }], older: '2026-01-01' } });
    });
    await page.route(/\/api\/tasks\/done\?before=/, down);
    await visit(page, '/done');
    const older = page.getByRole('button', { name: 'Show older' });
    await older.click();
    await expect(page.locator('[data-test="toast"]')).toContainText('could not be reached');
    await expect(row(page, title)).toBeVisible();

    await page.unroute(/\/api\/tasks\/done\?before=/);
    await older.click();
    await expect(older).toHaveCount(0);
});

test('a server error on the join page offers to try again', async ({ page }) => {
    await start(page);
    await page.route('**/api/friends/invites/*', (route) => route.fulfill({ status: 500, json: {} }));
    await visit(page, `/friends/join/${'a'.repeat(48)}`);
    await expect(failed(page)).toHaveCount(1);

    await page.unroute('**/api/friends/invites/*');
    await retry(page).click();
    await expect(retry(page)).toHaveCount(0);
    await expect(main(page).getByRole('link', { name: 'Back to friends' })).toBeVisible();
});

test('the sort queue leaves out a task completed since the inbox was seen', async ({ page }) => {
    const done = unique('Watered');
    const kept = unique('Pruned');
    await seedTask(page, done);
    await seedTask(page, kept);
    await start(page);
    await visit(page, '/inbox');
    await expect(row(page, done)).toBeVisible();

    await visit(page, '/all');
    const completed = page.waitForResponse((response) => response.url().endsWith('/complete') && response.ok());
    await page.getByRole('checkbox', { name: `Complete “${done}”` }).click();
    await completed;

    await visit(page, '/inbox/sort');
    await expect(main(page)).toContainText(kept);
    await expect(main(page)).not.toContainText(done);
    await expect(main(page)).toContainText('1 of 1');
});
