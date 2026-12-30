import { expect, test } from './support/test.js';
import { row, signIn, unique, written } from './support/session.js';
import { addStep, freshAccount, newTask, seedTask } from './support/adhd.js';

test('a task sorted into Water moves above every other quadrant in today', async ({ page }) => {
    await signIn(page);
    const task = unique('Fix the leak');
    await page.getByLabel('New task').fill(task);
    await page.getByLabel('New task').press('Enter');

    await row(page, task).getByRole('button', { name: `More actions for “${task}”` }).click();
    await page.getByRole('menuitemradio', { name: /Water/ }).click();

    await expect(row(page, task)).toHaveClass(/task-row--do_first/);
    const order = await page.locator('.shell__main .task-list').first().locator('.task-row').evaluateAll(
        (rows) => rows.map((element) => ({ text: element.textContent, first: element.classList.contains('task-row--do_first') })),
    );
    const position = order.findIndex((entry) => entry.text.includes(task));
    expect(order.slice(0, position + 1).every((entry) => entry.first)).toBe(true);

    await page.locator('.shell__rail').getByRole('link', { name: 'Tasks', exact: true }).click();
    await expect(page.locator('.matrix__zone--do_first .task-row', { hasText: task })).toBeVisible();
});

test('the matrix filters by project and plans tasks from its rows', async ({ page }) => {
    await signIn(page);
    const project = unique('Studio');
    const task = unique('Ink the fox');

    await page.locator('.shell__rail').getByRole('button', { name: 'New project' }).click();
    await page.getByRole('dialog').getByLabel('Name').fill(project);
    await page.getByRole('button', { name: 'Create project' }).click();
    await expect(page.getByRole('heading', { level: 1, name: project })).toBeVisible();
    await page.getByLabel('New task').fill(task);
    await page.getByLabel('New task').press('Enter');
    await row(page, task).getByRole('button', { name: `More actions for “${task}”` }).click();
    await page.getByRole('menuitemradio', { name: /Plant/ }).click();
    await expect(row(page, task)).toHaveClass(/task-row--schedule/);

    await page.locator('.shell__rail').getByRole('link', { name: 'Tasks', exact: true }).click();
    await expect(page.locator('.matrix__zone .task-row').filter({ hasNotText: project }).first()).toBeVisible();

    await page.getByRole('group', { name: 'Filter by project' }).getByRole('button', { name: project }).click();
    await expect(page).toHaveURL(/projects=/);
    await expect(page.locator('.matrix__zone--schedule .task-row', { hasText: task })).toBeVisible();
    await expect(page.locator('.matrix .task-row').filter({ hasNotText: project })).toHaveCount(0);

    const heights = await page.locator('.matrix__zone').evaluateAll((zones) => zones.map((zone) => zone.getBoundingClientRect().height));
    expect(new Set(heights).size).toBe(1);

    await row(page, task).getByRole('button', { name: 'Add to today' }).click();
    await expect(row(page, task).getByRole('button', { name: 'Remove from today' })).toBeVisible();

    await page.getByRole('button', { name: 'Show all' }).click();
    await expect(page).not.toHaveURL(/projects=/);
    await expect(page.locator('.matrix__zone .task-row').filter({ hasNotText: project }).first()).toBeVisible();
});

test('sorting a parent asks whether its subtasks move along', async ({ page }) => {
    await freshAccount(page);
    await page.goto('/inbox');
    const parent = unique('Fox drawing');
    const sketch = unique('Sketch');
    await newTask(page, parent);
    await addStep(page, parent, sketch);
    const question = page.getByRole('dialog', { name: 'Move the subtasks too?' });

    await row(page, parent).getByRole('button', { name: `More actions for “${parent}”` }).click();
    await page.getByRole('menuitemradio', { name: /Water/ }).click();
    let sorted = written(page, '/classify');
    await question.getByRole('button', { name: 'Leave them' }).click();
    await sorted;
    await expect(row(page, parent)).toHaveClass(/task-row--do_first/);
    await expect(row(page, sketch)).toHaveClass(/task-row--unsorted/);

    await row(page, parent).getByRole('button', { name: `More actions for “${parent}”` }).click();
    await page.getByRole('menuitemradio', { name: /Plant/ }).click();
    sorted = written(page, '/classify');
    await question.getByRole('button', { name: 'Move them too' }).click();
    await sorted;
    await expect(row(page, parent)).toHaveClass(/task-row--schedule/);
    await expect(row(page, sketch)).toHaveClass(/task-row--schedule/);
});

test('a crowded unsorted tray keeps every card whole and fits a phone', async ({ page }) => {
    await freshAccount(page);
    const titles = Array.from({ length: 16 }, (_, index) => unique(`Repot the cushion moss on the north windowsill before the frost, batch ${index}`));
    for (const title of titles) await seedTask(page, title);

    await page.locator('.shell__rail').getByRole('link', { name: 'Tasks', exact: true }).click();
    const tray = page.locator('.matrix__tasks--tray');
    await expect(tray.locator('> .task-row', { hasText: titles[15] })).toBeAttached();
    const clipped = await tray.locator('> .task-row').evaluateAll((rows) => rows.filter((element) => element.scrollHeight > element.clientHeight + 1).length);
    expect(clipped).toBe(0);

    await page.setViewportSize({ width: 360, height: 740 });
    const overflow = await tray.evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
});

test('a drag inside a quadrant holds after a reload and leaves the lists alone', async ({ page }) => {
    await freshAccount(page);
    for (const title of ['Apple', 'Banana']) {
        const created = await page.request.post('/api/tasks', { data: { title, plan: 'today', quadrant: 'do_first' } });
        expect(created.ok()).toBeTruthy();
    }
    const titles = page.locator('.matrix__zone--do_first .task-row__title');

    await page.goto('/matrix');
    await expect(titles).toHaveText(['Apple', 'Banana']);
    const saved = written(page, '/order');
    await row(page, 'Banana').dragTo(row(page, 'Apple'), { targetPosition: { x: 20, y: 4 } });
    await saved;

    await page.reload();
    await expect(titles).toHaveText(['Banana', 'Apple']);
    await page.goto('/');
    await expect(page.locator('.shell__main .task-row__title')).toHaveText(['Apple', 'Banana']);
});

const failSaves = (page, handler = (route) => route.fulfill({ status: 500 })) => page.route('**/api/matrix/*/order', handler);
const savingDrag = (page, source, target, then = () => {}) => expect(async () => {
    const answered = page.waitForResponse('**/api/matrix/*/order', { timeout: 2000 });
    await source.dragTo(target, { targetPosition: { x: 20, y: 4 } });
    await then();
    await answered;
}).toPass();

test('a failed save puts the quadrant back in its saved order', async ({ page }) => {
    await freshAccount(page);
    const ids = [];
    for (const title of ['Apple', 'Banana']) {
        const created = await page.request.post('/api/tasks', { data: { title, plan: 'today', quadrant: 'do_first' } });
        expect(created.ok()).toBeTruthy();
        ids.push((await created.json()).id);
    }
    const titles = page.locator('.matrix__zone--do_first .task-row__title');

    await page.goto('/matrix');
    await expect(titles).toHaveText(['Apple', 'Banana']);
    await failSaves(page);
    await page.route('**/api/matrix', (route) => route.abort());
    await savingDrag(page, row(page, 'Banana'), row(page, 'Apple'));
    await expect(page.getByTestId('toast').first()).toBeVisible();
    await expect(titles).toHaveText(['Apple', 'Banana']);

    await page.unroute('**/api/matrix');
    await page.unroute('**/api/matrix/*/order');
    await savingDrag(page, row(page, 'Banana'), row(page, 'Apple'));
    await page.reload();
    await expect(titles).toHaveText(['Banana', 'Apple']);

    await failSaves(page, async (route) => {
        expect((await page.request.delete(`/api/tasks/${ids[0]}`)).ok()).toBeTruthy();
        await route.fulfill({ status: 500 });
    });
    await savingDrag(page, row(page, 'Apple'), row(page, 'Banana'));
    await expect(titles).toHaveText(['Banana']);
});

test('a failed save returns a task dragged from a quadrant or the tray', async ({ page }) => {
    await freshAccount(page);
    await page.goto('/inbox');
    const parent = unique('Fox drawing');
    const loose = unique('Moss');
    await newTask(page, parent);
    await addStep(page, parent, unique('Sketch'));
    await row(page, parent).getByRole('button', { name: `More actions for “${parent}”` }).click();
    await page.getByRole('menuitemradio', { name: /Water/ }).click();
    const sorted = written(page, '/classify');
    await page.getByRole('dialog').getByRole('button', { name: 'Leave them' }).click();
    await sorted;
    await seedTask(page, loose);

    await page.goto('/matrix');
    const counts = page.locator('.matrix__count');
    await expect(counts).toHaveText(['1', '0', '0', '0', '2']);
    await failSaves(page);
    const schedule = page.locator('.matrix__zone--schedule .matrix__tasks');

    const sortedParent = page.locator('.matrix__zone--do_first .task-row', { hasText: parent });
    await savingDrag(page, sortedParent, schedule, () => page.getByRole('dialog').getByRole('button', { name: 'Move them too' }).click());
    await expect(page.getByTestId('toast').first()).toBeVisible();
    await expect(sortedParent).toBeVisible();
    await expect(counts).toHaveText(['1', '0', '0', '0', '2']);

    await savingDrag(page, row(page, loose), schedule);
    await expect(page.locator('.matrix__tasks--tray .task-row', { hasText: loose })).toBeVisible();
    await expect(counts).toHaveText(['1', '0', '0', '0', '2']);
});

test('a failed save keeps the project filter and the shown order', async ({ page }) => {
    await freshAccount(page);
    const project = await (await page.request.post('/api/projects', { data: { name: 'Studio', color: 'moss' } })).json();
    for (const [title, projectId] of [['Apple', project.id], ['Loose', null], ['Banana', project.id]]) {
        const created = await page.request.post('/api/tasks', { data: { title, projectId, plan: 'today', quadrant: 'do_first' } });
        expect(created.ok()).toBeTruthy();
    }
    const titles = page.locator('.matrix__zone--do_first .task-row__title');

    await page.goto(`/matrix?projects=${project.id}`);
    await expect(titles).toHaveText(['Apple', 'Banana']);
    await failSaves(page);
    await savingDrag(page, row(page, 'Banana'), row(page, 'Apple'));
    await expect(page.getByTestId('toast').first()).toBeVisible();
    await expect(titles).toHaveText(['Apple', 'Banana']);
    await expect(page).toHaveURL(/projects=/);
});
