import { expect, test } from './support/test.js';
import { row, unique } from './support/session.js';
import { MIN_TOUCH_REM, freshAccount } from './support/adhd.js';

const VIEWPORTS = [{ width: 820, height: 1180 }, { width: 1180, height: 820 }];

async function seed(page, title, data = {}) {
    const response = await page.request.post('/api/tasks', { data: { title, plan: 'today', ...data } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id;
}

async function project(page, name, color = 'berry') {
    const response = await page.request.post('/api/projects', { data: { name, color } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id;
}

async function subtask(page, parentId, title) {
    expect((await page.request.post(`/api/tasks/${parentId}/subtasks`, { data: { title } })).ok()).toBeTruthy();
}

async function repeat(page, id, title, projectId) {
    const response = await page.request.patch(`/api/tasks/${id}`, { data: { title, projectId, plan: 'today', recurrence: { interval: 1, unit: 'week' } } });
    expect(response.ok()).toBeTruthy();
}

async function adhdOn(page, path = '/') {
    expect((await page.request.patch('/api/me/settings', { data: { adhdMode: true } })).ok()).toBeTruthy();
    await page.goto(path);
}

const rem = (page) => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));

const sizeOf = (locator) => locator.evaluate((element) => ({ width: element.offsetWidth, height: element.offsetHeight }));

async function expectTouch(page, locator) {
    const box = await sizeOf(locator);
    const size = await rem(page);
    expect(box.width / size).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
    expect(box.height / size).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
}

async function expectTall(page, locator) {
    const size = await rem(page);
    for (const item of await locator.all()) {
        expect((await sizeOf(item)).height / size).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
    }
}

const menuOf = (page, title) => row(page, title).getByRole('button', { name: `More actions for “${title}”` });
const planOf = (page, title) => row(page, title).getByRole('button', { name: 'Plan' });
const sunOf = (page, title) => row(page, title).getByRole('button', { name: /(Add to|Remove from) today/ });
const checkOf = (page, title) => row(page, title).getByRole('checkbox', { name: /Complete|Reopen/ });
const pillOf = (page, title) => row(page, title).locator('button.task-row__folder');
const toast = (page) => page.getByTestId('toast');

async function seedHome(page) {
    await freshAccount(page);
    const id = await project(page, unique('Home').replace(' ', ''));
    const parent = unique('Parent');
    const water = unique('Water');
    const parentId = await seed(page, parent, { projectId: id });
    await subtask(page, parentId, unique('Step'));
    await seed(page, water, { projectId: id });
    await adhdOn(page, `/projects/${id}`);
    return { parent, water };
}

for (const viewport of VIEWPORTS) {
    test.describe(`ADHD touch ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true });

        test('row controls, popovers and calendar are at least 2.75rem', async ({ page }) => {
            const { parent, water } = await seedHome(page);

            await expectTouch(page, checkOf(page, water));
            await expectTouch(page, sunOf(page, water));
            await expectTouch(page, planOf(page, water));
            await expectTouch(page, menuOf(page, water));
            await expectTouch(page, pillOf(page, parent));
            await expectTouch(page, page.locator('.task-list__subtasks').getByRole('button', { name: 'Add a subtask' }));

            await planOf(page, water).tap();
            await expectTall(page, page.locator('.plan-menu .popover__item'));
            await page.getByRole('button', { name: 'Pick a date' }).tap();
            for (const day of (await page.locator('.calendar__day').all()).slice(0, 7)) await expectTouch(page, day);
            await expectTouch(page, page.locator('.calendar__nav').first());
            await expectTouch(page, page.locator('.calendar__nav').last());
            await page.keyboard.press('Escape');

            await menuOf(page, water).tap();
            await expectTall(page, page.getByRole('menuitem'));
            await expectTall(page, page.getByRole('menuitemradio'));
        });

        test('every row action works by tap', async ({ page }) => {
            const { parent, water } = await seedHome(page);

            await row(page, water).locator('.task-row__title').tap();
            await expect(page.getByRole('dialog', { name: 'Edit task' })).toBeVisible();
            await page.keyboard.press('Escape');

            await menuOf(page, water).tap();
            await page.getByRole('menuitem', { name: 'Edit' }).tap();
            await expect(page.getByRole('dialog', { name: 'Edit task' })).toBeVisible();
            await page.keyboard.press('Escape');

            await menuOf(page, parent).tap();
            await page.getByRole('menuitem', { name: 'Add a subtask' }).tap();
            await expect(page.getByLabel('New subtask')).toBeVisible();
            await page.keyboard.press('Escape');

            await expect(pillOf(page, parent)).toHaveAttribute('aria-expanded', 'true');
            await pillOf(page, parent).tap();
            await expect(pillOf(page, parent)).toHaveAttribute('aria-expanded', 'false');
            await pillOf(page, parent).tap();
            await expect(pillOf(page, parent)).toHaveAttribute('aria-expanded', 'true');

            const sun = sunOf(page, water);
            const before = await sun.getAttribute('aria-pressed');
            const plans = [];
            page.on('request', (request) => { if (request.method() === 'POST' && request.url().endsWith('/plan')) plans.push(request); });
            await sun.tap();
            await expect.poll(() => plans.length, 'the tap on the sun button sends the plan').toBe(1);
            expect((await plans[0].response()).ok()).toBeTruthy();
            await expect(sun).not.toHaveAttribute('aria-pressed', before);

            await planOf(page, water).tap();
            await page.getByRole('button', { name: 'Tomorrow' }).tap();
            await expect(row(page, water)).toContainText('Tomorrow');
            await page.goto('/upcoming');
            await expect(page.locator('.upcoming__header', { hasText: 'Tomorrow' })).toBeVisible();
            await expect(row(page, water)).toBeVisible();
            await page.goBack();

            await checkOf(page, water).tap();
            await expect(toast(page).filter({ hasText: `Done: “${water}”` })).toBeVisible();
        });

        test('Select from the menu, tap to add, the bulk bar sits beside the rail and above the last row', async ({ page }) => {
            await freshAccount(page);
            const titles = [];
            for (let index = 0; index < 16; index += 1) {
                titles.push(unique(`Task ${index}`));
                await seed(page, titles[index]);
            }
            await adhdOn(page, '/inbox');

            await menuOf(page, titles[0]).tap();
            await page.getByRole('menuitem', { name: 'Select' }).tap();
            await row(page, titles[1]).locator('.task-row__title').tap();
            await expect(page.locator('.task-row--selected')).toHaveCount(2);

            const bar = page.getByRole('toolbar', { name: 'Selected tasks' });
            for (const button of await bar.getByRole('button').all()) await expectTouch(page, button);

            const rail = await page.locator('.shell__rail').boundingBox();
            const box = await bar.boundingBox();
            expect(box.x).toBeGreaterThanOrEqual(rail.x + rail.width);
            expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);

            await page.locator('#main').evaluate((main) => main.scrollTo(0, main.scrollHeight));
            const last = await page.locator('.shell__main .task-row').last().boundingBox();
            const after = await bar.boundingBox();
            expect(last.y + last.height).toBeLessThanOrEqual(after.y);
        });

        test('Make it a subtask of… nests by tap', async ({ page }) => {
            await freshAccount(page);
            const home = await project(page, 'Home');
            const work = await project(page, 'Work');
            const [mover, holder, host, inner, loop, loose, desk] = ['Mover', 'Holder', 'Host', 'Inner', 'Loop', 'Loose', 'Desk'].map((name) => unique(name));
            await seed(page, mover, { projectId: home });
            await seed(page, holder, { projectId: home });
            const hostId = await seed(page, host, { projectId: home });
            await subtask(page, hostId, inner);
            const loopId = await seed(page, loop, { projectId: home });
            await repeat(page, loopId, loop, home);
            await seed(page, loose);
            await seed(page, desk, { projectId: work });
            await adhdOn(page, `/projects/${home}`);

            await menuOf(page, mover).tap();
            await page.getByRole('menuitem', { name: 'Make it a subtask of…' }).tap();
            const dialog = page.getByRole('dialog', { name: 'Make it a subtask of…' });
            await expect(dialog.getByRole('button', { name: holder })).toBeVisible();
            await expect(dialog.locator('.parent-sheet__choice').first()).toBeFocused();

            await expect(dialog.locator('h3')).toHaveText(['Home', 'Inbox', 'Work']);
            for (const title of [holder, host, loop, loose, desk]) await expect(dialog.getByRole('button', { name: title })).toBeVisible();
            await expect(dialog.getByRole('button', { name: mover })).toHaveCount(0);
            await expect(dialog.getByRole('button', { name: inner })).toHaveCount(0);
            await expectTouch(page, dialog.getByRole('button', { name: 'Close' }));
            await expectTall(page, dialog.locator('.parent-sheet__choice'));

            await dialog.getByRole('button', { name: holder }).tap();
            await expect(dialog).toBeHidden();
            await expect(toast(page).filter({ hasText: `“${mover}” is now a subtask of “${holder}”.` })).toBeVisible();
            await expect(page.locator('.task-list__subtasks .task-row', { hasText: mover })).toBeVisible();

            for (const title of [loop, host]) {
                await menuOf(page, title).tap();
                await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
                await expect(page.getByRole('menuitem', { name: 'Make it a subtask of…' })).toHaveCount(0);
                await page.keyboard.press('Escape');
            }
        });

        test('Quadrant picker and the sheet close button', async ({ page }) => {
            const { water } = await seedHome(page);

            await row(page, water).locator('.task-row__title').tap();
            const dialog = page.getByRole('dialog', { name: 'Edit task' });
            await expect(dialog).toBeVisible();
            await expectTouch(page, dialog.getByRole('button', { name: 'Close' }));
            await expectTall(page, dialog.locator('.quadrant-picker').getByRole('radio'));
        });

        test('the sheet says when nothing can hold the task', async ({ page }) => {
            await freshAccount(page);
            const title = unique('Alone');
            await seed(page, title);
            await adhdOn(page, '/inbox');

            await menuOf(page, title).tap();
            await page.getByRole('menuitem', { name: 'Make it a subtask of…' }).tap();

            const dialog = page.getByRole('dialog', { name: 'Make it a subtask of…' });
            await expect(dialog.getByText('There\'s no other open task to put it under.')).toBeVisible();
            await expect(dialog.getByRole('button')).toHaveCount(1);
        });
    });
}

test.describe('ADHD touch, All tasks on a landscape iPad', () => {
    test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true });

    test('keeps the row actions visible', async ({ page }) => {
        await freshAccount(page);
        const title = unique('Dense');
        await seed(page, title);
        await adhdOn(page, '/all');
        await page.mouse.move(0, 0);

        const item = row(page, title);
        for (const control of [sunOf(page, title), planOf(page, title), menuOf(page, title)]) {
            await expect(control).toBeVisible();
            await expectTouch(page, control);
        }
        const heading = await item.locator('.task-row__title').boundingBox();
        const meta = await item.locator('.task-row__meta').boundingBox();
        expect(meta.y).toBeGreaterThanOrEqual(heading.y + heading.height - 1);
    });
});

test.describe('ADHD touch, matrix', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    test('stacks on a portrait iPad and stays 2x2 on a landscape one', async ({ page }) => {
        await freshAccount(page);
        for (const quadrant of ['do_first', 'schedule', 'delegate', 'eliminate']) await seed(page, unique(`A fairly long ${quadrant} task title`), { quadrant });
        await adhdOn(page, '/matrix');

        const board = await page.locator('.matrix__board').boundingBox();
        const zones = page.locator('.matrix__zone');
        for (const zone of (await zones.all()).slice(0, 4)) expect(Math.abs((await zone.boundingBox()).width - board.width)).toBeLessThanOrEqual(2);
        const size = await rem(page);
        for (const title of (await page.locator('.matrix__zone .task-row__title').all()).slice(0, 4)) expect((await title.boundingBox()).width / size).toBeGreaterThanOrEqual(6);

        await page.setViewportSize({ width: 1180, height: 820 });
        const first = await zones.nth(0).boundingBox();
        const second = await zones.nth(1).boundingBox();
        const wide = await page.locator('.matrix__board').boundingBox();
        expect(second.y).toBe(first.y);
        expect(first.width).toBeLessThan(wide.width / 2);
    });
});

test.describe('ADHD off is unchanged', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    test('sizes, matrix and menu stay as before', async ({ page }) => {
        await freshAccount(page);
        const title = unique('Plain');
        await seed(page, title);
        await seed(page, unique('Urgent'), { quadrant: 'do_first' });
        await seed(page, unique('Later'), { quadrant: 'schedule' });
        await page.goto('/');

        const size = await rem(page);
        const sun = await sunOf(page, title).boundingBox();
        const more = await menuOf(page, title).boundingBox();
        expect([sun.width / size, sun.height / size]).toEqual([2, 2]);
        expect([more.width / size, more.height / size]).toEqual([2.25, 2.25]);

        await menuOf(page, title).tap();
        await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
        await expect(page.getByRole('menuitem', { name: 'Make it a subtask of…' })).toHaveCount(0);
        await page.keyboard.press('Escape');

        await page.goto('/matrix');
        const zones = page.locator('.matrix__zone');
        expect((await zones.nth(1).boundingBox()).y).toBe((await zones.nth(0).boundingBox()).y);
    });
});
