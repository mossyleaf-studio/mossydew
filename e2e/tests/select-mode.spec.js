import { expect, test } from './support/test.js';
import { row, unique } from './support/session.js';
import { MIN_TOUCH_REM, dismissCelebration, freshAccount, parisDay, seedStep, seedTask } from './support/adhd.js';

const SIZES = [
    { name: 'phone', options: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'desktop', options: { viewport: { width: 1440, height: 900 }, hasTouch: false } },
];

const selectToggle = (page, name = 'Select') => page.locator('.page-header').getByRole('button', { name, exact: true });
const bar = (page) => page.getByRole('toolbar', { name: 'Selected tasks' });
const selector = (page, title) => row(page, title).getByRole('checkbox', { name: `Select “${title}”` });
const check = (page, title) => row(page, title).getByRole('checkbox', { name: `Complete “${title}”` });
const height = (locator) => locator.evaluate((element) => element.offsetHeight);

async function expectTouch(page, locator) {
    const size = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    const box = await locator.evaluate((element) => ({ width: element.offsetWidth, height: element.offsetHeight }));
    expect(box.width / size).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
    expect(box.height / size).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
}

const expectNoOverflow = async (page) => expect(await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return [...document.querySelectorAll('.page-header button')].filter((button) => button.getBoundingClientRect().right > width).length + (document.documentElement.scrollWidth > width ? 1 : 0);
})).toBe(0);

async function seedProject(page, name) {
    const response = await page.request.post('/api/projects', { data: { name, color: 'berry' } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id;
}

for (const { name, options } of SIZES) {
    test.describe(name, () => {
        test.use(options);
        const press = (locator) => (options.hasTouch ? locator.tap() : locator.click());

        test('select, apply, start again and cancel on Today, the Inbox and a project', async ({ page }) => {
            await freshAccount(page);
            const projectId = await seedProject(page, unique('Garden'));
            const pages = [['/', { plan: 'today' }], ['/inbox', {}], [`/projects/${projectId}`, { projectId }]];
            for (const [path, data] of pages) {
                const [first, second, kept] = [unique('One'), unique('Two'), unique('Kept')];
                for (const title of [first, second, kept]) await seedTask(page, title, data);
                await page.goto(path);
                const before = await height(row(page, first));
                await expectTouch(page, selectToggle(page));

                await press(selectToggle(page));
                await expect(selectToggle(page, 'Cancel')).toBeFocused();
                await expect(selector(page, first)).toHaveAttribute('aria-checked', 'false');
                await expect(check(page, first)).toHaveCount(0);
                await expect(row(page, first).locator('.task-row__actions')).toBeHidden();
                await expect(bar(page)).toHaveCount(0);
                await expectTouch(page, selector(page, first));
                expect(await height(row(page, first))).toBe(before);

                await press(row(page, first).locator('.task-row__title'));
                await press(selector(page, second));
                await expect(page.getByRole('dialog')).toHaveCount(0);
                await expect(bar(page)).toContainText('2 selected');
                await press(bar(page).getByRole('button', { name: 'Complete' }));
                await expect(page.getByTestId('toast')).toContainText('2');
                await expect(bar(page)).toHaveCount(0);
                if (path === '/') await dismissCelebration(page);
                await expect(check(page, kept)).toBeVisible();

                await press(selectToggle(page));
                await press(selector(page, kept));
                await press(selector(page, kept));
                await expect(bar(page)).toHaveCount(0);
                await expect(selector(page, kept)).toBeVisible();
                await press(selector(page, kept));
                await press(selectToggle(page, 'Cancel'));
                await expect(bar(page)).toHaveCount(0);
                await expect(check(page, kept)).toBeVisible();
                await expect(selectToggle(page)).toBeVisible();
            }
        });
    });
}

test.describe('rows and header', () => {
    test.use(SIZES[0].options);

    test('earlier days alone offer it, subtasks are selectable and the pill still folds', async ({ page }) => {
        await freshAccount(page);
        const [late, step] = [unique('Late'), unique('Step')];
        const parent = await seedTask(page, late, { plan: 'date', planDate: parisDay(-2) });
        await seedStep(page, parent, step);
        await page.goto('/');

        await selectToggle(page).tap();
        await expect(selector(page, late)).toBeVisible();
        await expect(selector(page, step)).toBeVisible();
        const pill = row(page, late).locator('button.task-row__folder');
        await pill.tap();
        await expect(pill).toHaveAttribute('aria-expanded', 'false');
        await expect(selector(page, step)).toBeHidden();
        await expect(bar(page)).toHaveCount(0);

        await selector(page, late).focus();
        await page.keyboard.press('Space');
        await expect(selector(page, late)).toHaveAttribute('aria-checked', 'true');
        await row(page, late).focus();
        await page.keyboard.press('x');
        await expect(selector(page, late)).toHaveAttribute('aria-checked', 'false');
        await page.keyboard.press('e');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(row(page, late).locator('.task-row__actions')).toBeVisible();
        await expect(selectToggle(page)).toBeVisible();
    });

    test('a row whose meta wraps keeps its size', async ({ page }) => {
        await freshAccount(page);
        const projectId = await seedProject(page, 'Garden maintenance');
        const title = 'Water the ferns';
        await seedTask(page, title, { plan: 'today', projectId, dueOn: parisDay(3) });
        await page.goto('/');
        const size = () => row(page, title).evaluate((element) => [element.offsetHeight, element.querySelector('.task-row__main').offsetWidth]);
        const before = await size();

        await selectToggle(page).tap();
        await expect(selector(page, title)).toBeVisible();
        expect(await size()).toEqual(before);
        await selectToggle(page, 'Cancel').tap();
        await expect(check(page, title)).toBeVisible();
        expect(await size()).toEqual(before);
    });

    test('goes away with the last open task and leaves no gap', async ({ page }) => {
        await freshAccount(page);
        await page.goto('/');
        await expect(page.locator('.page-header__actions')).toBeHidden();

        const only = unique('Only');
        await seedTask(page, only, { plan: 'today' });
        await page.goto('/');
        await selectToggle(page).tap();
        await selector(page, only).tap();
        await bar(page).getByRole('button', { name: 'Deselect all' }).tap();
        await expect(check(page, only)).toBeVisible();

        await selectToggle(page).tap();
        const removed = await page.request.get('/api/tasks/today');
        const [task] = (await removed.json()).today;
        expect((await page.request.delete(`/api/tasks/${task.id}`)).ok()).toBeTruthy();
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        await expect(row(page, only)).toHaveCount(0);
        await expect(page.locator('.page-header__actions')).toBeHidden();

        const next = unique('Next');
        await page.getByLabel('New task').fill(next);
        await page.getByLabel('New task').press('Enter');
        await expect(check(page, next)).toBeVisible();
        await expect(selectToggle(page)).toBeVisible();
    });

    test('a selection made by Ctrl-click keeps checks and actions, and Cancel clears it', async ({ page }) => {
        await freshAccount(page);
        const title = unique('Ctrl');
        await seedTask(page, title);
        await page.goto('/inbox');
        await row(page, title).locator('.task-row__title').click({ modifiers: ['ControlOrMeta'] });

        await expect(bar(page)).toContainText('1 selected');
        await expect(check(page, title)).toBeVisible();
        await expect(row(page, title).locator('.task-row__actions')).toBeVisible();
        await selectToggle(page, 'Cancel').tap();
        await expect(bar(page)).toHaveCount(0);
    });

    test('fits 390px in French with a long project name and the sorting button', async ({ page }) => {
        await freshAccount(page);
        expect((await page.request.patch('/api/me/settings', { data: { language: 'fr' } })).ok()).toBeTruthy();
        const projectId = await seedProject(page, 'Rempotage'.repeat(6));
        await seedTask(page, unique('Today'), { plan: 'today' });
        await seedTask(page, unique('Inbox'));
        await seedTask(page, unique('Proj'), { projectId });

        for (const path of ['/', '/inbox', `/projects/${projectId}`]) {
            await page.goto(path);
            await expect(selectToggle(page, 'Sélectionner')).toBeVisible();
            await expectNoOverflow(page);
            const rowTop = () => page.locator('.task-row').first().evaluate((element) => element.getBoundingClientRect().top);
            const before = await rowTop();
            await selectToggle(page, 'Sélectionner').tap();
            await expect(selectToggle(page, 'Annuler')).toBeVisible();
            expect(await rowTop()).toBe(before);
            await expectNoOverflow(page);
        }
    });
});
