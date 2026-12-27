import { expect, test } from './support/test.js';
import { row, unique } from './support/session.js';
import { MIN_TOUCH_REM, freshAccount } from './support/adhd.js';

const VIEWPORTS = [{ width: 820, height: 1180 }, { width: 1180, height: 820 }];

async function seed(page, title, data = {}) {
    const response = await page.request.post('/api/tasks', { data: { title, plan: 'today', ...data } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id;
}

async function subtask(page, parentId, title) {
    expect((await page.request.post(`/api/tasks/${parentId}/subtasks`, { data: { title } })).ok()).toBeTruthy();
}

async function project(page, name) {
    const response = await page.request.post('/api/projects', { data: { name, color: 'berry' } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id;
}

async function adhdOn(page, path = '/') {
    expect((await page.request.patch('/api/me/settings', { data: { adhdMode: true } })).ok()).toBeTruthy();
    await page.goto(path);
}

async function expectTouch(page, locator) {
    const size = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    const box = await locator.evaluate((element) => ({ width: element.offsetWidth, height: element.offsetHeight }));
    expect(box.width / size).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
    expect(box.height / size).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
}

const card = (page) => page.getByRole('region', { name: 'Next up' });
const doNext = (page, title) => row(page, title).getByRole('button', { name: `Do “${title}” next` });
const tomorrowOf = (page, title) => row(page, title).getByRole('button', { name: `Move “${title}” to tomorrow` });
const selectToggle = (page, name = 'Select') => page.locator('.page-header').getByRole('button', { name, exact: true });
const bar = (page) => page.getByRole('toolbar', { name: 'Selected tasks' });
const selector = (page, title) => row(page, title).getByRole('checkbox', { name: `Select “${title}”` });

for (const viewport of VIEWPORTS) {
    test.describe(`${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true });

        test('Do next puts the row on the card and keeps it after a reload and Focus', async ({ page }) => {
            await freshAccount(page);
            const [a, b, c] = [unique('Alpha'), unique('Bravo'), unique('Charlie')];
            await seed(page, a, { quadrant: 'do_first' });
            await seed(page, b, { quadrant: 'schedule' });
            await seed(page, c, { quadrant: 'schedule' });
            await adhdOn(page);

            await expect(card(page)).toContainText(a);
            await doNext(page, b).tap();
            await expect(card(page)).toContainText(b);
            await expect(row(page, b)).toHaveCount(0);
            await expect(row(page, a)).toBeVisible();
            await expect(card(page).getByRole('button', { name: 'Start' })).toBeFocused();

            await page.reload();
            await expect(card(page)).toContainText(b);

            await card(page).getByRole('button', { name: 'Start' }).tap();
            await expect(page).toHaveURL(/\/focus\//);
            await page.getByRole('button', { name: 'Leave' }).tap();
            await page.waitForURL('/');
            await expect(card(page)).toContainText(b);
        });

        test('Do next on a parent shows its first open step', async ({ page }) => {
            await freshAccount(page);
            const [a, p, s1, s2] = [unique('Alpha'), unique('Parent'), unique('Step one'), unique('Step two')];
            await seed(page, a, { quadrant: 'do_first' });
            const parent = await seed(page, p, { quadrant: 'schedule' });
            await subtask(page, parent, s1);
            await subtask(page, parent, s2);
            await adhdOn(page);

            await doNext(page, p).tap();
            await expect(card(page)).toContainText(`Step of “${p}”`);
            await expect(card(page)).toContainText(s1);
        });

        test('Tomorrow moves the block and Undo brings it back', async ({ page }) => {
            await freshAccount(page);
            const [a, p, s1] = [unique('Alpha'), unique('Parent'), unique('Step')];
            await seed(page, a, { quadrant: 'do_first' });
            const parent = await seed(page, p, { quadrant: 'schedule' });
            await subtask(page, parent, s1);
            await adhdOn(page);

            await tomorrowOf(page, p).tap();
            await expect(row(page, p)).toHaveCount(0);
            await expect(row(page, s1)).toHaveCount(0);
            const toast = page.getByTestId('toast').filter({ hasText: `Moved to tomorrow: “${p}”` });
            await expect(toast).toBeVisible();
            await toast.getByRole('button', { name: 'Undo' }).tap();
            await expect(row(page, p)).toBeVisible();
            await expect(row(page, s1)).toBeVisible();

            await card(page).getByRole('button', { name: `Move “${a}” to tomorrow` }).tap();
            await expect(card(page)).toContainText(`Step of “${p}”`);
        });

        test('Select picks rows by tap on Today, the Inbox and a project', async ({ page }) => {
            await freshAccount(page);
            const projectId = await project(page, unique('Garden'));
            const sets = {
                '/': [unique('T1'), unique('T2'), unique('T3'), unique('T4')],
                '/inbox': [unique('I1'), unique('I2'), unique('I3')],
                [`/projects/${projectId}`]: [unique('P1'), unique('P2'), unique('P3')],
            };
            await seed(page, sets['/'][0], { quadrant: 'do_first' });
            for (const title of sets['/'].slice(1)) await seed(page, title);
            for (const title of sets['/inbox']) await seed(page, title, { plan: undefined });
            for (const title of sets[`/projects/${projectId}`]) await seed(page, title, { plan: undefined, projectId });
            await adhdOn(page);

            for (const [path, titles] of Object.entries(sets)) {
                await page.goto(path);
                const picked = path === '/' ? titles.slice(1) : titles;
                await selectToggle(page).tap();
                for (const title of picked) {
                    await expect(selector(page, title)).toBeVisible();
                    await expect(row(page, title).locator('.task-row__actions')).toBeHidden();
                }
                await selector(page, picked[0]).tap();
                await row(page, picked[1]).locator('.task-row__title').tap();
                await selector(page, picked[2]).tap();
                await expect(bar(page)).toContainText('3 selected');
                await expect(page.getByRole('menu')).toHaveCount(0);
                await expect(page.getByRole('dialog', { name: 'Edit task' })).toHaveCount(0);
                for (const title of picked) await expect(selector(page, title)).toHaveAttribute('aria-checked', 'true');
                await selectToggle(page, 'Cancel').tap();
                await expect(bar(page)).toBeHidden();
                await expect(page.locator('.task-row--selected')).toHaveCount(0);
                await expect(selectToggle(page)).toBeVisible();
            }
        });

        test('a bulk action ends select mode, deselecting the last row does not', async ({ page }) => {
            await freshAccount(page);
            const [a, b] = [unique('I1'), unique('I2')];
            await seed(page, a, { plan: undefined });
            await seed(page, b, { plan: undefined });
            await adhdOn(page, '/inbox');

            await selectToggle(page).tap();
            await selector(page, a).tap();
            await selector(page, a).tap();
            await expect(bar(page)).toBeHidden();
            await expect(selectToggle(page, 'Cancel')).toBeVisible();
            await expect(selector(page, a)).toBeVisible();

            await selector(page, a).tap();
            await bar(page).getByRole('button', { name: 'Plan' }).tap();
            await page.getByRole('menuitem', { name: 'Tomorrow' }).tap();
            await expect(selectToggle(page)).toBeVisible();
            await expect(page.getByRole('checkbox', { name: /^Select “/ })).toHaveCount(0);
        });

        test('new controls are touch-sized, icon-only, Brain dump last', async ({ page }) => {
            await freshAccount(page);
            const [a, b] = [unique('Alpha'), unique('Bravo')];
            await seed(page, a, { quadrant: 'do_first' });
            await seed(page, b);
            await adhdOn(page);

            for (const control of [doNext(page, b), tomorrowOf(page, b), card(page).getByRole('button', { name: `Move “${a}” to tomorrow` }), selectToggle(page)]) await expectTouch(page, control);
            await expect(row(page, b).getByText('Do next', { exact: true })).toHaveCount(0);
            await expect(row(page, b).getByText('Tomorrow', { exact: true })).toHaveCount(0);
            await expect(doNext(page, b)).toHaveAttribute('title', 'Do next');

            await selectToggle(page).tap();
            await expectTouch(page, selector(page, b));
            await selectToggle(page, 'Cancel').tap();

            for (const path of ['/', '/inbox']) {
                await page.goto(path);
                await expect(page.locator('.page-header__actions').getByRole('button').last()).toContainText('Brain dump');
            }
        });
    });
}

test.describe('phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('row buttons wrap under the title and the pill hides while selecting', async ({ page }) => {
        await freshAccount(page);
        const [a, b] = [unique('Alpha'), unique('Bravo')];
        await seed(page, a, { quadrant: 'do_first' });
        await seed(page, b);
        await adhdOn(page);

        await expect(row(page, b).getByText('Do next', { exact: true })).toBeHidden();
        const main = await row(page, b).locator('.task-row__main').boundingBox();
        const actions = await row(page, b).locator('.task-row__actions').boundingBox();
        expect(actions.y).toBeGreaterThanOrEqual(main.y + main.height - 1);
        await expect(page.getByTestId('brain-dump')).toBeVisible();
        await selectToggle(page).tap();
        await expect(page.getByTestId('brain-dump')).toBeHidden();
    });
});

test.describe('mode off', () => {
    test.use({ viewport: VIEWPORTS[0], hasTouch: true });

    test('no quick buttons, the Select toggle is there, the menu Select keeps the old look', async ({ page }) => {
        await freshAccount(page);
        const projectId = await project(page, unique('Garden'));
        const [t, i, p] = [unique('Today'), unique('Inbox'), unique('Proj')];
        await seed(page, t);
        await seed(page, i, { plan: undefined });
        await seed(page, p, { plan: undefined, projectId });
        await page.goto('/');

        for (const path of ['/', '/inbox', `/projects/${projectId}`]) {
            await page.goto(path);
            await expect(page.locator('.shell__main .task-row').first()).toBeVisible();
            await expect(page.getByRole('button', { name: /” next$|to tomorrow$/ })).toHaveCount(0);
            await expect(selectToggle(page)).toBeVisible();
        }

        await page.goto('/inbox');
        await row(page, i).getByRole('button', { name: `More actions for “${i}”` }).tap();
        await page.getByRole('menuitem', { name: 'Select' }).tap();
        await expect(row(page, i).getByRole('checkbox', { name: /^Complete/ })).toBeVisible();
        await expect(row(page, i).getByRole('button', { name: 'Plan' })).toBeVisible();
    });
});

test.describe('French', () => {
    test.use({ viewport: VIEWPORTS[1], hasTouch: true });

    test('labels and toast are translated', async ({ page }) => {
        await freshAccount(page);
        const [a, b] = [unique('Alpha'), unique('Bravo')];
        await seed(page, a, { quadrant: 'do_first' });
        await seed(page, b);
        expect((await page.request.patch('/api/me/settings', { data: { language: 'fr' } })).ok()).toBeTruthy();
        await adhdOn(page);

        await expect(row(page, b).getByRole('button', { name: `Faire « ${b} » maintenant` })).toHaveAttribute('title', 'Faire maintenant');
        await expect(row(page, b).getByRole('button', { name: `Reporter « ${b} » à demain` })).toHaveAttribute('title', 'Demain');
        await expect(selectToggle(page, 'Sélectionner')).toBeVisible();
        await selectToggle(page, 'Sélectionner').tap();
        await expect(selectToggle(page, 'Annuler')).toBeVisible();
        await selectToggle(page, 'Annuler').tap();

        await row(page, b).getByRole('button', { name: `Reporter « ${b} » à demain` }).tap();
        await expect(page.getByTestId('toast')).toHaveText(new RegExp(`Reportée à demain\\s:\\s«\\s${b}\\s»`));
    });
});
