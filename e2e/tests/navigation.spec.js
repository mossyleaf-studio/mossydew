import { expect, test } from '@playwright/test';
import { freshAccount } from './support/adhd.js';
import { adhdOn, rail, seedProjects } from './support/scroll.js';
import { unique } from './support/session.js';

const strip = (page) => page.locator('.section-tabs');
const FORMER = ['Matrix', 'All tasks', 'Done', 'Herbarium', 'Greenhouse', 'Achievements', 'Statistics', 'Mysteries'];

async function mysteriesOn(page) {
    expect((await page.request.put('/api/me/mysteries', { data: { enabled: true } })).ok()).toBeTruthy();
    await page.reload();
}

async function expectSixEntries(page) {
    await expect(rail(page).getByTestId('nav-entry')).toHaveText(['Today', 'Inbox', 'Upcoming', 'Garden', 'Friends', 'Settings']);
    for (const name of FORMER) {
        await expect(rail(page).getByRole('link', { name, exact: true })).toHaveCount(0);
    }
}

const REACH = [
    ['Upcoming', ['Upcoming']],
    ['All tasks', ['Upcoming', 'All tasks']],
    ['Matrix', ['Upcoming', 'Matrix']],
    ['Done', ['Upcoming', 'Done']],
    ['Herbarium', ['Garden']],
    ['Greenhouse', ['Garden', 'Greenhouse']],
    ['Moss Mysteries', ['Garden', 'Mysteries']],
    ['Achievements', ['Garden', 'Achievements']],
    ['Statistics', ['Garden', 'Statistics']],
    ['Projects', ['All projects']],
    ['Friends', ['Friends']],
    ['Settings', ['Settings']],
    ['Credits', ['Settings', 'Credits and licences']],
];

async function reachAll(page, act) {
    await mysteriesOn(page);
    for (const [title, steps] of REACH) {
        expect(steps.length).toBeLessThanOrEqual(2);
        await page.goto('/');
        await rail(page).getByRole('link', { name: steps[0], exact: true })[act]();
        if (steps[1]) await page.locator('#main').getByRole('link', { name: steps[1], exact: true }).first()[act]();
        await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
    }
}

test('the rail has six entries, with Moss Mysteries off and on', async ({ page }) => {
    await freshAccount(page);
    await expectSixEntries(page);
    await mysteriesOn(page);
    await expectSixEntries(page);
});

test('every old URL opens its page with the right entry and tab', async ({ page }) => {
    await freshAccount(page);
    await adhdOn(page);
    await mysteriesOn(page);
    const name = unique('Orchard');
    const created = await page.request.post('/api/projects', { data: { name, color: 'berry' } });
    expect(created.ok()).toBeTruthy();
    const { id } = await created.json();
    expect((await page.request.post('/api/tasks', { data: { title: unique('Loose') } })).ok()).toBeTruthy();
    const pages = [
        ['/upcoming', 'Upcoming', 'Upcoming', 'Upcoming'],
        ['/all', 'All tasks', 'Upcoming', 'All tasks'],
        ['/matrix', 'Matrix', 'Upcoming', 'Matrix'],
        ['/done', 'Done', 'Upcoming', 'Done'],
        ['/herbarium', 'Herbarium', 'Garden', 'Herbarium'],
        ['/greenhouse', 'Greenhouse', 'Garden', 'Greenhouse'],
        ['/mysteries', 'Moss Mysteries', 'Garden', 'Mysteries'],
        ['/achievements', 'Achievements', 'Garden', 'Achievements'],
        ['/stats', 'Statistics', 'Garden', 'Statistics'],
        ['/projects', 'Projects', 'All projects', null],
        [`/projects/${id}`, name, name, null],
        ['/friends', 'Friends', 'Friends', null],
        ['/settings', 'Settings', 'Settings', null],
        ['/credits', 'Credits', 'Settings', null],
        ['/inbox/sort', 'Sort the inbox', 'Inbox', null],
    ];
    for (const [path, title, entry, tab] of pages) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
        await expect(rail(page).locator('.nav-menu__link--active')).toHaveText([entry]);
        if (tab) await expect(strip(page).locator('[aria-current="page"]')).toHaveText(tab);
        else await expect(strip(page)).toHaveCount(0);
    }
});

test('every former page is two clicks away from Today', async ({ page }) => {
    await freshAccount(page);
    await reachAll(page, 'click');
});

test('the projects group folds, remembers it, and keeps the current project', async ({ page }) => {
    await freshAccount(page);
    const ids = await seedProjects(page, 3);
    await page.reload();
    const toggle = rail(page).getByRole('button', { name: 'Projects', exact: true });
    const rows = rail(page).locator('.nav-menu__link--project');
    const names = await rows.allTextContents();
    expect(names).toHaveLength(3);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(rows).toHaveCount(0);
    await expect(rail(page).getByRole('link', { name: 'All projects' })).toHaveCount(0);
    await page.reload();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(rows).toHaveCount(0);
    await page.goto(`/projects/${ids[1]}`);
    await expect(rows).toHaveText([names[1]]);
    await expect(rows).toHaveClass(/nav-menu__link--active/);
    await toggle.click();
    await expect(rows).toHaveText(names);
    await expect(rail(page).getByRole('link', { name: 'All projects' })).toBeVisible();
});

test('the rail and the strip speak French', async ({ page }) => {
    await freshAccount(page);
    expect((await page.request.put('/api/me/language', { data: { language: 'fr' } })).ok()).toBeTruthy();
    await page.reload();
    await expect(rail(page).getByTestId('nav-entry')).toHaveText(['Aujourd’hui', 'Boîte de réception', 'À venir', 'Jardin', 'Amis', 'Réglages']);
    await expect(rail(page).getByRole('link', { name: 'Tous les projets' })).toBeVisible();
    await page.goto('/matrix');
    await expect(page.getByRole('navigation', { name: 'Vues des tâches' }).locator('[aria-current="page"]')).toHaveText('Matrice');
});

test.describe('on an iPad', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    test('every former page is two taps away from Today', async ({ page }) => {
        await freshAccount(page);
        await reachAll(page, 'tap');
    });

    test('every rail and strip target is at least 2.75rem tall', async ({ page }) => {
        await freshAccount(page);
        await seedProjects(page, 2);
        await page.goto('/matrix');
        const targets = [
            rail(page).locator('.nav-menu__link'),
            rail(page).getByRole('button', { name: 'Projects', exact: true }),
            rail(page).getByRole('button', { name: 'New project' }),
            strip(page).getByRole('link'),
        ];
        for (const target of targets) {
            for (const element of await target.all()) {
                expect((await element.boundingBox()).height).toBeGreaterThanOrEqual(44);
            }
        }
        await page.goto('/stats');
        for (const element of await strip(page).getByRole('link').all()) {
            expect((await element.boundingBox()).height).toBeGreaterThanOrEqual(44);
        }
    });
});
