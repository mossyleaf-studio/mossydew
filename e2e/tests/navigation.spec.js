import { expect, test } from './support/test.js';
import { freshAccount } from './support/adhd.js';
import { adhdOn, rail, seedProjects } from './support/scroll.js';
import { unique } from './support/session.js';

const strip = (page) => page.locator('.section-tabs');
const FORMER = ['Upcoming', 'Matrix', 'All tasks', 'Done', 'Herbarium', 'Greenhouse', 'Achievements', 'Statistics', 'Mysteries'];

async function mysteriesOn(page) {
    expect((await page.request.patch('/api/me/settings', { data: { mysteries: true } })).ok()).toBeTruthy();
    await page.reload();
}

async function expectSevenEntries(page) {
    await expect(rail(page).getByTestId('nav-entry')).toHaveText(['Today', 'Inbox', 'Tasks', 'Garden', 'Progress', 'Friends', 'Settings']);
    for (const name of FORMER) {
        await expect(rail(page).getByRole('link', { name, exact: true })).toHaveCount(0);
    }
}

const REACH = {
    'Tasks and Garden': [
        ['Matrix', ['Tasks']],
        ['Upcoming', ['Tasks', 'Upcoming']],
        ['All tasks', ['Tasks', 'All tasks']],
        ['Done', ['Tasks', 'Done']],
        ['Herbarium', ['Garden', 'Herbarium']],
        ['Greenhouse', ['Garden']],
        ['Moss Mysteries', ['Garden', 'Mysteries']],
    ],
    'all other': [
        ['Achievements', ['Progress', 'Achievements']],
        ['Statistics', ['Progress']],
        ['Projects', ['All projects']],
        ['Friends', ['Friends']],
        ['Settings', ['Settings']],
        ['Credits', ['Settings', 'Credits and licences']],
    ],
};

async function reachAll(page, pages, act) {
    await mysteriesOn(page);
    for (const [title, steps] of pages) {
        expect(steps.length).toBeLessThanOrEqual(2);
        await rail(page).getByRole('link', { name: 'Today', exact: true })[act]();
        await expect(page.getByRole('heading', { level: 1, name: 'Today', exact: true })).toBeVisible();
        await rail(page).getByRole('link', { name: steps[0], exact: true })[act]();
        if (steps[1]) await page.locator('#main').getByRole('link', { name: steps[1], exact: true }).first()[act]();
        await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
    }
}

test('the rail has seven entries, with Moss Mysteries off and on', async ({ page }) => {
    await freshAccount(page);
    await expectSevenEntries(page);
    await mysteriesOn(page);
    await expectSevenEntries(page);
});

test('Garden opens the greenhouse and Progress opens statistics', async ({ page }) => {
    await freshAccount(page);
    await page.goto('/');
    await rail(page).getByRole('link', { name: 'Garden', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Greenhouse', exact: true })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Garden' }).locator('[aria-current="page"]')).toHaveText('Greenhouse');
    await rail(page).getByRole('link', { name: 'Progress', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Statistics', exact: true })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Progress' }).locator('[aria-current="page"]')).toHaveText('Statistics');
    await expect(strip(page).getByRole('link')).toHaveText(['Statistics', 'Achievements']);
});

test('Garden and Progress sit apart from Friends and Settings', async ({ page }) => {
    await freshAccount(page);
    const [garden, progress, friends] = await Promise.all(['Garden', 'Progress', 'Friends'].map((name) => rail(page).getByRole('link', { name, exact: true }).boundingBox()));
    const inner = progress.y - (garden.y + garden.height);
    const outer = friends.y - (progress.y + progress.height);
    expect(inner).toBeGreaterThan(0);
    expect(outer).toBeGreaterThanOrEqual(4 * inner);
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
        ['/upcoming', 'Upcoming', 'Tasks', 'Upcoming'],
        ['/all', 'All tasks', 'Tasks', 'All tasks'],
        ['/matrix', 'Matrix', 'Tasks', 'Matrix'],
        ['/done', 'Done', 'Tasks', 'Done'],
        ['/herbarium', 'Herbarium', 'Garden', 'Herbarium'],
        ['/greenhouse', 'Greenhouse', 'Garden', 'Greenhouse'],
        ['/mysteries', 'Moss Mysteries', 'Garden', 'Mysteries'],
        ['/achievements', 'Achievements', 'Progress', 'Achievements'],
        ['/stats', 'Statistics', 'Progress', 'Statistics'],
        ['/projects', 'Projects', 'All projects', null],
        [`/projects/${id}`, name, name, null],
        ['/friends', 'Friends', 'Friends', null],
        ['/settings', 'Settings', 'Settings', null],
        ['/settings/changelog', 'What\'s new', 'Settings', null],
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

for (const [group, pages] of Object.entries(REACH)) {
    test(`${group} former pages are two clicks away from Today`, async ({ page }) => {
        await freshAccount(page);
        await reachAll(page, pages, 'click');
    });
}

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
    expect((await page.request.patch('/api/me/settings', { data: { language: 'fr' } })).ok()).toBeTruthy();
    await page.reload();
    await expect(rail(page).getByTestId('nav-entry')).toHaveText(['Aujourd’hui', 'Boîte de réception', 'Tâches', 'Jardin', 'Progression', 'Amis', 'Réglages']);
    await expect(rail(page).getByRole('link', { name: 'Tous les projets' })).toBeVisible();
    await page.goto('/matrix');
    await expect(page.getByRole('navigation', { name: 'Vues des tâches' }).locator('[aria-current="page"]')).toHaveText('Matrice');
    await page.goto('/stats');
    await expect(page.getByRole('navigation', { name: 'Progression' }).locator('[aria-current="page"]')).toHaveText('Statistiques');
});

const outlineShows = (element) => {
    const { outlineStyle, outlineOffset, outlineWidth } = getComputedStyle(element);
    const reach = Math.max(0, parseFloat(outlineOffset) + parseFloat(outlineWidth));
    const box = element.getBoundingClientRect();
    const scroller = element.closest('.shell__rail, .nav-drawer');
    const view = scroller.getBoundingClientRect();
    const top = view.top + scroller.clientTop;
    const left = view.left + scroller.clientLeft;
    return outlineStyle !== 'none'
        && box.top - reach >= top - 0.5 && box.bottom + reach <= top + scroller.clientHeight + 0.5
        && box.left - reach >= left - 0.5 && box.right + reach <= left + scroller.clientWidth + 0.5;
};

async function tabThrough(page, menu, key, until) {
    const focused = page.locator(':focus');
    for (let step = 0; step < 60; step++) {
        await page.keyboard.press(key);
        await expect(menu.locator(':focus')).toHaveCount(1);
        const label = (await focused.getAttribute('aria-label')) ?? (await focused.innerText()).trim();
        expect(await focused.evaluate(outlineShows), `outline of ${label}`).toBe(true);
        if (label === until) return;
    }
    throw new Error(`${until} never focused`);
}

const scrolls = (locator) => locator.evaluate((element) => element.scrollHeight > element.clientHeight);

const spaceUnderSettings = (locator) => locator.evaluate((element) => {
    element.scrollTo(0, element.scrollHeight);
    const settings = element.querySelector('a[href="/settings"]').getBoundingClientRect();
    return Math.round(element.getBoundingClientRect().bottom - settings.bottom - parseFloat(getComputedStyle(element).paddingBottom));
});

for (const height of [900, 600]) {
    test(`every focus outline of a scrolling rail shows whole at 1440x${height}`, async ({ page }) => {
        await page.setViewportSize({ width: 1440, height });
        await freshAccount(page);
        await seedProjects(page);
        await page.reload();
        await expect(rail(page).locator('.nav-menu__link--project')).toHaveCount(20);
        expect(await scrolls(rail(page))).toBe(true);
        await rail(page).getByRole('link', { name: 'mossydew', exact: true }).focus();
        await tabThrough(page, rail(page), 'Tab', 'Settings');
        await tabThrough(page, rail(page), 'Shift+Tab', 'mossydew');
    });
}

test('the rail keeps its bottom padding under Settings, scrolling or not', async ({ page }) => {
    await freshAccount(page);
    expect(await scrolls(rail(page))).toBe(false);
    expect(await spaceUnderSettings(rail(page))).toBe(0);
    await seedProjects(page);
    await page.reload();
    await expect(rail(page).locator('.nav-menu__link--project')).toHaveCount(20);
    expect(await scrolls(rail(page))).toBe(true);
    expect(await spaceUnderSettings(rail(page))).toBe(0);
});

test.describe('in the Menu drawer', () => {
    test.use({ viewport: { width: 390, height: 900 } });

    test('Settings stays at the bottom when all fits and shows its whole outline when it scrolls', async ({ page }) => {
        await freshAccount(page);
        const drawer = page.locator('.nav-drawer');
        const open = page.getByRole('button', { name: 'Menu' });
        await open.click();
        await expect(drawer.getByRole('link', { name: 'Settings', exact: true })).toBeVisible();
        expect(await scrolls(drawer)).toBe(false);
        await expect.poll(() => spaceUnderSettings(drawer)).toBe(0);
        await seedProjects(page);
        await page.setViewportSize({ width: 390, height: 600 });
        await page.reload();
        await open.click();
        await expect(drawer.locator('.nav-menu__link--project')).toHaveCount(20);
        expect(await scrolls(drawer)).toBe(true);
        await drawer.getByRole('link', { name: 'mossydew', exact: true }).focus();
        await tabThrough(page, drawer, 'Tab', 'Settings');
        const close = drawer.getByRole('button', { name: 'Close' });
        await close.focus();
        await page.keyboard.press('Shift+Tab');
        const settings = drawer.getByRole('link', { name: 'Settings', exact: true });
        await expect(settings).toBeFocused();
        expect(await settings.evaluate(outlineShows)).toBe(true);
        await page.keyboard.press('Tab');
        await expect(close).toBeFocused();
        expect(await close.evaluate(outlineShows)).toBe(true);
    });
});

test.describe('on an iPad', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    for (const [group, pages] of Object.entries(REACH)) {
        test(`${group} former pages are two taps away from Today`, async ({ page }) => {
            await freshAccount(page);
            await reachAll(page, pages, 'tap');
        });
    }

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
        for (const path of ['/greenhouse', '/stats']) {
            await page.goto(path);
            for (const element of await strip(page).getByRole('link').all()) {
                expect((await element.boundingBox()).height).toBeGreaterThanOrEqual(44);
            }
        }
    });
});
