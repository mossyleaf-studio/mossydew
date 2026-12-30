import { expect, test } from './support/test.js';
import { freshAccount, parisDay } from './support/adhd.js';
import { row, unique } from './support/session.js';
import { zoneSpaceTests } from './support/zone-space.js';

const zones = (page) => page.getByRole('complementary', { name: 'Drop zones' });
const zone = (page, label) => zones(page).locator('.drop-zone', { hasText: label });
const names = (page, list) => zones(page).getByRole('list', { name: list }).locator('.drop-zone');

async function create(page, path, data) {
    const response = await page.request.post(path, { data });
    expect(response.ok()).toBeTruthy();
    return response.json();
}

const project = (page, name = unique('Zone project')) => create(page, '/api/projects', { name, color: 'berry' });
const task = (page, data = {}) => create(page, '/api/tasks', { title: unique('Zone task'), ...data });
const show = async (page, id) => (await page.request.get(`/api/tasks/${id}`)).json();
const dragOnto = (page, source, label) => source.dragTo(zone(page, label));

test.beforeEach(async ({ page }) => {
    await freshAccount(page);
});

test('the zones list the quadrants then the projects on Today, Inbox, a project and Upcoming only', async ({ page }) => {
    const first = await project(page, unique('Alpha'));
    const second = await project(page, unique('Beta'));

    for (const path of ['/', '/inbox', `/projects/${first.id}`, '/upcoming']) {
        await page.goto(path);
        await expect(zones(page)).toBeVisible();
        await expect(names(page, 'Quadrants')).toHaveText(['Water', 'Plant', 'Trim', 'Compost', 'No quadrant']);
        await expect(names(page, 'Projects')).toHaveText([first.name, second.name, 'No project']);
    }

    for (const path of ['/matrix', '/all', '/done', '/projects', '/settings']) {
        await page.goto(path);
        await expect(page.locator('.shell__main')).toBeVisible();
        await expect(zones(page)).toHaveCount(0);
    }
});

test('dropping a task on a quadrant, no quadrant, a project and no project assigns it and changes nothing else', async ({ page }) => {
    const target = await project(page);
    const dueOn = parisDay(5);
    const created = await task(page, { plan: 'today', dueOn, notes: 'Keep me' });
    await page.goto('/');
    await expect(row(page, created.title)).toBeVisible();

    await dragOnto(page, row(page, created.title), 'Plant');
    await expect(row(page, created.title)).toHaveClass(/task-row--schedule/);

    const writes = [];
    page.on('request', (request) => { if (request.method() !== 'GET') writes.push(request.url()); });
    await dragOnto(page, row(page, created.title), 'Plant');
    await dragOnto(page, row(page, created.title), 'No project');
    await page.waitForTimeout(300);
    expect(writes).toEqual([]);

    await dragOnto(page, row(page, created.title), 'No quadrant');
    await expect(row(page, created.title)).toHaveClass(/task-row--unsorted/);

    await dragOnto(page, row(page, created.title), 'Trim');
    await expect(row(page, created.title)).toHaveClass(/task-row--delegate/);
    await dragOnto(page, row(page, created.title), target.name);
    await expect.poll(async () => (await show(page, created.id)).projectId).toBe(target.id);
    expect(await show(page, created.id)).toMatchObject({ title: created.title, notes: 'Keep me', quadrant: 'delegate', plannedOn: parisDay(0), dueOn });

    await page.goto(`/projects/${target.id}`);
    await expect(row(page, created.title)).toBeVisible();
    await dragOnto(page, row(page, created.title), 'Water');
    await expect(row(page, created.title)).toHaveClass(/task-row--do_first/);
    await dragOnto(page, row(page, created.title), 'No project');
    await expect.poll(async () => (await show(page, created.id)).projectId).toBeNull();
    expect(await show(page, created.id)).toMatchObject({ title: created.title, quadrant: 'do_first', plannedOn: parisDay(0), dueOn });
});

test('a project drop takes the subtasks along and a subtask is refused by project zones but not quadrant zones', async ({ page }) => {
    const source = await project(page);
    const other = await project(page);
    const parent = await task(page, { projectId: source.id });
    const child = await create(page, `/api/tasks/${parent.id}/subtasks`, { title: unique('Zone step') });
    await page.goto(`/projects/${source.id}`);
    const step = page.locator('.task-list__subtasks .task-row', { hasText: child.title });
    await expect(step).toBeVisible();

    await dragOnto(page, step, other.name);
    await dragOnto(page, step, 'No project');
    await dragOnto(page, step, 'Plant');
    await expect(step).toHaveClass(/task-row--schedule/);
    expect(await show(page, child.id)).toMatchObject({ projectId: source.id, quadrant: 'schedule', parentId: parent.id });
    expect((await show(page, parent.id)).quadrant).toBeNull();

    await dragOnto(page, row(page, parent.title).locator('.task-row__title'), other.name);
    await expect.poll(async () => (await show(page, parent.id)).projectId).toBe(other.id);
    expect((await show(page, child.id)).projectId).toBe(other.id);
});

test('a parent with open subtasks asks before moving quadrant and cancelling changes nothing', async ({ page }) => {
    const parent = await task(page);
    const child = await create(page, `/api/tasks/${parent.id}/subtasks`, { title: unique('Zone step') });
    await page.goto('/inbox');
    const question = page.getByRole('dialog', { name: 'Move the subtasks too?' });

    await dragOnto(page, row(page, parent.title).locator('.task-row__title'), 'Water');
    await expect(question).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(question).toBeHidden();
    expect((await show(page, parent.id)).quadrant).toBeNull();
    expect((await show(page, child.id)).quadrant).toBeNull();

    await dragOnto(page, row(page, parent.title).locator('.task-row__title'), 'Water');
    await question.getByRole('button', { name: 'Move them too' }).click();
    await expect.poll(async () => (await show(page, child.id)).quadrant).toBe('do_first');
    expect((await show(page, parent.id)).quadrant).toBe('do_first');
});

test('in Upcoming a zone assigns without replanning and days still replan', async ({ page }) => {
    const target = await project(page);
    const created = await task(page, { plan: 'today' });
    await page.goto('/upcoming');
    const today = page.locator('.upcoming__day--today');
    await expect(today.locator('.task-row', { hasText: created.title })).toBeVisible();

    await dragOnto(page, row(page, created.title), target.name);
    await expect.poll(async () => (await show(page, created.id)).projectId).toBe(target.id);
    await dragOnto(page, row(page, created.title), 'Plant');
    await expect.poll(async () => (await show(page, created.id)).quadrant).toBe('schedule');
    await dragOnto(page, row(page, created.title), 'No project');
    await expect.poll(async () => (await show(page, created.id)).projectId).toBeNull();
    expect((await show(page, created.id)).plannedOn).toBe(parisDay(0));
    await expect(today.locator('.task-row', { hasText: created.title })).toBeVisible();

    await row(page, created.title).dragTo(page.locator('.upcoming__day').nth(1).locator('.upcoming__tasks'));
    await expect.poll(async () => (await show(page, created.id)).plannedOn).toBe(parisDay(1));
});

async function sweep(page, from, via, to) {
    const center = async (locator) => {
        await locator.scrollIntoViewIfNeeded();
        const box = await locator.boundingBox();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const start = await center(from);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (const stop of via) {
        const next = await center(stop);
        await page.mouse.move(next.x, next.y, { steps: 12 });
    }
    const end = await center(to);
    await page.mouse.move(end.x, end.y, { steps: 12 });
    await page.mouse.up();
}

test('in Upcoming a refused subtask released on a project zone after crossing a day is not replanned', async ({ page }) => {
    const other = await project(page);
    const parent = await task(page, { plan: 'today' });
    const child = await create(page, `/api/tasks/${parent.id}/subtasks`, { title: unique('Zone step') });
    expect((await page.request.post(`/api/tasks/${child.id}/plan`, { data: { when: 'today', date: null } })).ok()).toBeTruthy();
    await page.goto('/upcoming');
    const step = page.locator('.upcoming__day--today .task-row', { hasText: child.title });
    await expect(step).toBeVisible();
    const writes = [];
    page.on('request', (request) => { if (request.method() !== 'GET') writes.push(request.url()); });

    await sweep(page, step, [page.locator('.upcoming__day').nth(2).locator('.upcoming__tasks')], zone(page, other.name));
    await page.waitForTimeout(400);

    expect(writes).toEqual([]);
    expect((await show(page, child.id)).plannedOn).toBe(parisDay(0));
    await expect(page.locator('.upcoming__day--today .task-row', { hasText: child.title })).toBeVisible();
});

test.describe('touch', () => {
    test.use({ hasTouch: true });

    test('in Upcoming a long-press drag onto a zone assigns it without replanning', async ({ page }) => {
        const target = await project(page);
        const created = await task(page, { plan: 'today' });
        await page.goto('/upcoming');
        const source = row(page, created.title);
        await expect(source).toBeVisible();
        const client = await page.context().newCDPSession(page);
        const touch = (type, point) => client.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
        const centre = async (locator) => {
            const box = await locator.boundingBox();
            return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        };

        const from = await centre(source);
        await touch('touchStart', from);
        await page.waitForTimeout(350);
        const plant = await centre(zone(page, 'Plant'));
        for (let step = 1; step <= 12; step++) {
            await touch('touchMove', { x: from.x + ((plant.x - from.x) * step) / 12, y: from.y + ((plant.y - from.y) * step) / 12 });
        }
        await expect(zone(page, 'Plant')).toHaveClass(/drop-zone--drop/);
        await touch('touchEnd');

        await expect.poll(async () => (await show(page, created.id)).quadrant).toBe('schedule');
        expect((await show(page, created.id)).plannedOn).toBe(parisDay(0));

        const bottom = await centre(zone(page, target.name));
        await touch('touchStart', await centre(row(page, created.title)));
        await page.waitForTimeout(350);
        await touch('touchMove', bottom);
        await touch('touchEnd');
        await expect.poll(async () => (await show(page, created.id)).projectId).toBe(target.id);
    });
});

test('a row still drops onto another row to become its subtask', async ({ page }) => {
    const parent = await task(page);
    const child = await task(page);
    await page.goto('/inbox');

    await row(page, child.title).dragTo(row(page, parent.title).getByRole('button', { name: parent.title, exact: true }));
    await expect.poll(async () => (await show(page, child.id)).parentId).toBe(parent.id);
});

test('the Settings switch hides and shows the zones and is remembered', async ({ page }) => {
    await page.goto('/settings');
    const toggle = page.getByRole('switch', { name: 'Drop zones' });
    await expect(toggle).toBeChecked();

    await toggle.click();
    await page.goto('/inbox');
    await expect(page.locator('.shell__main')).toBeVisible();
    await expect(zones(page)).toHaveCount(0);

    await page.goto('/settings');
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    await page.goto('/inbox');
    await expect(zones(page)).toBeVisible();
});

test('long project names stay inside the section without horizontal scroll', async ({ page }) => {
    await project(page, 'W'.repeat(60));
    await page.goto('/inbox');
    await expect(zones(page)).toBeVisible();

    expect(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await zones(page).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
});

for (const [width, section] of [[1280, 320], [1440, 480], [1920, 480]]) {
    test(`at ${width}px the section is ${section}px wide and the page keeps its room`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/inbox');

        expect((await page.locator('.shell__zones').boundingBox()).width).toBe(section);
        expect((await page.locator('.shell__main').boundingBox()).width).toBeGreaterThanOrEqual(700);
        expect(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth)).toBe(true);
    });
}

test.describe('narrow windows', () => {
    for (const width of [390, 820, 1100]) {
        test(`${width}px hides the zones and keeps the page as is`, async ({ page }) => {
            await page.setViewportSize({ width, height: 900 });
            await page.goto('/inbox');
            await expect(page.locator('.shell__main')).toBeVisible();

            await expect(zones(page)).toBeHidden();
            expect(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth)).toBe(true);
        });
    }
});

zoneSpaceTests({ scrollbarsTakeRoom: false });
