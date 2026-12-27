import { expect, test } from './support/test.js';
import { freshAccount, parisDay, switchAdhdOn } from './support/adhd.js';
import { row, unique } from './support/session.js';

const zone = (page, label) => page.getByRole('complementary', { name: 'Drop zones' }).locator('.drop-zone', { hasText: label });
const bar = (page) => page.getByRole('toolbar', { name: 'Selected tasks' });
const title = (page, task) => row(page, task.title).locator('.task-row__title');

async function create(page, path, data) {
    const response = await page.request.post(path, { data });
    expect(response.ok()).toBeTruthy();
    return response.json();
}

const project = (page) => create(page, '/api/projects', { name: unique('Hold project'), color: 'berry' });
const task = (page, data = {}) => create(page, '/api/tasks', { title: unique('Hold task'), ...data });
const show = async (page, id) => (await page.request.get(`/api/tasks/${id}`)).json();

async function finger(page) {
    const client = await page.context().newCDPSession(page);
    const send = (type, point) => client.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
    let at;
    return {
        async down(locator) {
            await locator.scrollIntoViewIfNeeded();
            const box = await locator.boundingBox();
            at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
            await send('touchStart', at);
        },
        async nudge(x, y) {
            at = { x: at.x + x, y: at.y + y };
            await send('touchMove', at);
        },
        async moveTo(locator) {
            const box = await locator.boundingBox();
            const to = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
            const from = at;
            for (let step = 1; step <= 12; step++) {
                at = { x: from.x + ((to.x - from.x) * step) / 12, y: from.y + ((to.y - from.y) * step) / 12 };
                await send('touchMove', at);
            }
        },
        up: () => send('touchEnd'),
    };
}

async function hold(page, touch, locator) {
    await touch.down(locator);
    await page.waitForTimeout(700);
    await touch.up();
}

test.beforeEach(async ({ page }) => {
    await freshAccount(page);
});

test.describe('landscape iPad', () => {
    test.use({ viewport: { width: 1366, height: 1024 }, hasTouch: true });

    for (const adhd of [false, true]) {
        for (const [name, path] of [['Today', '/'], ['Upcoming', '/upcoming'], ['the matrix', '/matrix']]) {
            test(`hold and release selects on ${name}${adhd ? ' in ADHD mode' : ''}`, async ({ page }) => {
                const first = await task(page, { plan: 'today', quadrant: 'do_first' });
                const second = await task(page, { plan: 'today', quadrant: 'do_first' });
                if (adhd) await switchAdhdOn(page);
                await page.goto(path);
                await expect(row(page, second.title)).toBeVisible();
                const touch = await finger(page);
                const target = adhd && path === '/' ? second : first;
                const other = target === first ? second : first;
                await expect(row(page, target.title)).toBeVisible();

                await touch.down(title(page, target));
                await touch.nudge(4, 4);
                await page.waitForTimeout(700);
                await expect(row(page, target.title)).toHaveClass(/task-row--held/);
                await touch.up();

                await expect(bar(page)).toContainText('1 selected');
                await expect(page.getByRole('dialog')).toHaveCount(0);
                if (path !== '/' || !adhd) {
                    await title(page, other).tap();
                    await expect(bar(page)).toContainText('2 selected');
                    await hold(page, touch, title(page, other));
                    await expect(bar(page)).toContainText('1 selected');
                }
                await hold(page, touch, title(page, target));
                await expect(bar(page)).toBeHidden();
            });
        }
    }

    test('moving early or holding a control selects nothing', async ({ page }) => {
        const created = await task(page, { plan: 'today' });
        await page.goto('/');
        const touch = await finger(page);

        await touch.down(title(page, created));
        await touch.nudge(0, -30);
        await page.waitForTimeout(700);
        await touch.up();
        await expect(bar(page)).toBeHidden();

        await hold(page, touch, row(page, created.title).getByRole('button', { name: `More actions for “${created.title}”` }));
        await expect(bar(page)).toBeHidden();
    });

    test('a mouse held down selects nothing', async ({ page }) => {
        const created = await task(page, { plan: 'today' });
        await page.goto('/');
        await title(page, created).hover();
        await page.mouse.down();
        await page.waitForTimeout(700);
        await expect(row(page, created.title)).not.toHaveClass(/task-row--held/);
        await page.mouse.up();
        await expect(bar(page)).toBeHidden();
    });

    test('hold and move drags a task on Upcoming and the matrix', async ({ page }) => {
        const created = await task(page, { plan: 'today', quadrant: 'do_first' });
        await page.goto('/upcoming');
        await expect(row(page, created.title)).toBeVisible();
        const touch = await finger(page);

        await touch.down(row(page, created.title));
        await page.waitForTimeout(700);
        await touch.moveTo(zone(page, 'Plant'));
        await touch.up();
        await expect.poll(async () => (await show(page, created.id)).quadrant).toBe('schedule');
        await expect(bar(page)).toBeHidden();

        await page.goto('/matrix');
        await touch.down(row(page, created.title));
        await page.waitForTimeout(700);
        await touch.moveTo(page.locator('.matrix__zone--delegate .matrix__tasks'));
        await touch.up();
        await expect.poll(async () => (await show(page, created.id)).quadrant).toBe('delegate');
        await expect(bar(page)).toBeHidden();
    });

    for (const [name, path, target, quadrant] of [['Upcoming', '/upcoming', (page) => zone(page, 'Plant'), 'schedule'], ['the matrix', '/matrix', (page) => page.locator('.matrix__zone--delegate .matrix__tasks'), 'delegate']]) {
        test(`a tremor before the drag delay still lets a held task be dragged on ${name}`, async ({ page }) => {
            const created = await task(page, { plan: 'today', quadrant: 'do_first' });
            await page.goto(path);
            const touch = await finger(page);

            await touch.down(row(page, created.title));
            await page.waitForTimeout(60);
            await touch.nudge(6, 4);
            await page.waitForTimeout(700);
            await touch.moveTo(target(page));
            await touch.up();

            await expect.poll(async () => (await show(page, created.id)).quadrant).toBe(quadrant);
        });
    }

    test('a selection dragged by touch in Upcoming assigns every task without replanning', async ({ page }) => {
        const target = await project(page);
        const first = await task(page, { plan: 'today' });
        const second = await task(page, { plan: 'today' });
        await page.goto('/upcoming');
        const touch = await finger(page);
        await hold(page, touch, title(page, first));
        await title(page, second).tap();
        await expect(bar(page)).toContainText('2 selected');

        await touch.down(row(page, first.title));
        await page.waitForTimeout(350);
        await touch.moveTo(zone(page, target.name));
        await expect(page.getByRole('status').filter({ hasText: 'Moving 2 tasks' })).toBeVisible();
        await touch.up();

        await expect(page.getByTestId('toast').getByText('Applied to 2 tasks.')).toBeVisible();
        for (const each of [first, second]) expect(await show(page, each.id)).toMatchObject({ projectId: target.id, plannedOn: parisDay(0) });
        await expect(bar(page)).toBeHidden();
    });
});

async function select(page, tasks) {
    for (const each of tasks) await title(page, each).click({ modifiers: ['ControlOrMeta'] });
}

const drag = (page, source, label) => row(page, source.title).locator('.task-row__title').dragTo(zone(page, label));
const applied = (page, count) => expect(page.getByTestId('toast').getByText(`Applied to ${count} tasks.`).last()).toBeVisible();

test('a selection dragged onto each kind of zone does what the bar does', async ({ page }) => {
    const target = await project(page);
    const parent = await task(page);
    const child = await create(page, `/api/tasks/${parent.id}/subtasks`, { title: unique('Hold step') });
    const other = await task(page);
    await page.goto('/inbox');
    const question = page.getByRole('dialog', { name: 'Move the subtasks too?' });

    await select(page, [parent, other]);
    await expect(row(page, child.title)).not.toHaveAttribute('draggable', 'true');
    await drag(page, other, 'Water');
    await page.keyboard.press('Escape');
    await expect(question).toBeHidden();
    await expect(bar(page)).toContainText('2 selected');

    await drag(page, other, 'Water');
    await question.getByRole('button', { name: 'Move them too' }).click();
    await applied(page, 2);
    for (const each of [parent, other, child]) await expect.poll(async () => (await show(page, each.id)).quadrant).toBe('do_first');
    await expect(bar(page)).toBeHidden();

    await select(page, [parent, other]);
    await drag(page, other, 'No quadrant');
    await question.getByRole('button', { name: 'Leave them' }).click();
    await expect.poll(async () => (await show(page, other.id)).quadrant).toBeNull();

    await select(page, [child, other]);
    await drag(page, other, target.name);
    await expect.poll(async () => (await show(page, other.id)).projectId).toBe(target.id);
    expect((await show(page, child.id)).projectId).toBeNull();

    await page.goto(`/projects/${target.id}`);
    const third = await task(page, { projectId: target.id });
    await page.reload();
    await select(page, [other, third]);
    await drag(page, third, 'No project');
    await applied(page, 2);
    for (const each of [other, third]) expect((await show(page, each.id)).projectId).toBeNull();
});

test('a refused task is counted and a selection dropped outside a zone stays', async ({ page }) => {
    const first = await task(page);
    const second = await task(page);
    const third = await task(page);
    await page.goto('/inbox');
    const writes = [];
    page.on('request', (request) => { if (request.method() !== 'GET') writes.push(request.url()); });

    await select(page, [first, second]);
    await row(page, first.title).dragTo(title(page, third));
    await page.waitForTimeout(300);
    expect(writes).toEqual([]);
    await expect(bar(page)).toContainText('2 selected');

    await page.route(`**/api/tasks/${first.id}/classify`, (route) => route.fulfill({ status: 422, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'Nope.' }) }));
    await drag(page, second, 'Plant');
    await expect(page.getByTestId('toast').getByText('Applied to 1, failed for 1: Nope.')).toBeVisible();
    await expect(bar(page)).toBeHidden();
});

test('a selection dropped on a day in Upcoming is not replanned', async ({ page }) => {
    const first = await task(page, { plan: 'today' });
    const second = await task(page, { plan: 'today' });
    await page.goto('/upcoming');
    await select(page, [first, second]);
    const writes = [];
    page.on('request', (request) => { if (request.method() !== 'GET') writes.push(request.url()); });

    await row(page, first.title).dragTo(page.locator('.upcoming__day').nth(1).locator('.upcoming__tasks'));
    await page.waitForTimeout(400);

    expect(writes).toEqual([]);
    await expect(page.locator('.upcoming__day--today .task-row--selected')).toHaveCount(2);
});

test('a selection dragged over another day and released outside every list is not replanned', async ({ page }) => {
    const first = await task(page, { plan: 'today' });
    const second = await task(page, { plan: 'today' });
    await page.goto('/upcoming');
    await select(page, [first, second]);
    const writes = [];
    page.on('request', (request) => { if (request.method() !== 'GET') writes.push(request.url()); });
    const day = page.locator('.upcoming__day').nth(2).locator('.upcoming__tasks');

    await row(page, first.title).hover();
    await page.mouse.down();
    await day.hover();
    await day.hover({ position: { x: 40, y: 20 } });
    await expect(day.locator('[data-task]')).toHaveCount(1);
    await page.getByRole('heading', { level: 1 }).hover();
    await page.mouse.up();
    await page.waitForTimeout(400);

    expect(writes).toEqual([]);
    await expect(page.locator('.upcoming__day--today .task-row--selected')).toHaveCount(2);
});

test('a task changed after it was selected is compared as it is now', async ({ page }) => {
    const created = await task(page, { quadrant: 'do_first' });
    await page.goto('/inbox');
    await select(page, [created]);
    await row(page, created.title).getByRole('button', { name: `More actions for “${created.title}”` }).click();
    await page.getByRole('menuitemradio', { name: /Plant/ }).click();
    await expect.poll(async () => (await show(page, created.id)).quadrant).toBe('schedule');
    await expect(bar(page)).toContainText('1 selected');

    await bar(page).getByRole('button', { name: 'Matrix' }).click();
    await page.getByRole('menuitem', { name: /Water/ }).click();

    await expect.poll(async () => (await show(page, created.id)).quadrant).toBe('do_first');
});
