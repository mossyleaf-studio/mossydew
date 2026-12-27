import { expect, test } from './support/test.js';
import { row, signInFast, unique, written } from './support/session.js';

test.beforeEach(async ({ page }) => {
    const account = unique('moss').replace(' ', '-');
    await signInFast(page, account, { email: `${account}@mossyleaf.test`, name: 'Moss' });
});

test('selected tasks are sorted, planned and completed together', async ({ page }) => {
    const tasks = [unique('Rake'), unique('Prune'), unique('Mulch')];
    await page.goto('/inbox');
    for (const task of tasks) {
        await page.getByLabel('New task').fill(task);
        await page.getByLabel('New task').press('Enter');
        await expect(row(page, task)).toBeVisible();
    }

    await row(page, tasks[0]).locator('.task-row__title').click({ modifiers: ['ControlOrMeta'] });
    await row(page, tasks[1]).locator('.task-row__title').click();
    await row(page, tasks[2]).focus();
    await page.keyboard.press('x');
    const bar = page.getByRole('toolbar', { name: 'Selected tasks' });
    await expect(bar).toContainText('3 selected');
    await expect(row(page, tasks[0])).toHaveAttribute('draggable', 'true');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await bar.getByRole('button', { name: 'Matrix' }).click();
    await page.getByRole('menuitem', { name: /Plant/ }).click();
    await expect(page.getByTestId('toast').getByText('Applied to 3 tasks.')).toBeVisible();
    await expect(bar).toBeHidden();

    await row(page, tasks[0]).locator('.task-row__meta').click({ modifiers: ['ControlOrMeta'] });
    await row(page, tasks[1]).locator('.task-row__title').click({ modifiers: ['Shift'] });
    await expect(page.getByRole('toolbar', { name: 'Selected tasks' })).toContainText('2 selected');
    await page.getByRole('toolbar', { name: 'Selected tasks' }).getByRole('button', { name: 'Complete' }).click();
    await expect(row(page, tasks[0])).toBeHidden();
    await expect(row(page, tasks[1])).toBeHidden();
    await expect(row(page, tasks[2])).toBeVisible();

    await row(page, tasks[2]).focus();
    await page.keyboard.press('x');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('toolbar', { name: 'Selected tasks' })).toBeHidden();
});

async function family(page, ...steps) {
    const parent = unique('Parent');
    await page.goto('/inbox');
    await page.getByLabel('New task').fill(parent);
    await page.getByLabel('New task').press('Enter');
    await row(page, parent).getByRole('button', { name: `More actions for “${parent}”` }).click();
    await page.getByRole('menuitem', { name: 'Add a subtask' }).click();
    for (const step of steps) {
        await page.getByLabel('New subtask').fill(step);
        await page.getByLabel('New subtask').press('Enter');
        await expect(row(page, step)).toBeVisible();
    }
    await page.getByLabel('New subtask').press('Escape');
    return parent;
}

async function unfold(page, parent) {
    await row(page, parent).getByRole('button', { name: `Show the subtasks of “${parent}”` }).click();
}

async function select(page, ...titles) {
    await row(page, titles[0]).locator('.task-row__title').click({ modifiers: ['ControlOrMeta'] });
    for (const title of titles.slice(1)) await row(page, title).locator('.task-row__title').click();
}

const bar = (page) => page.getByRole('toolbar', { name: 'Selected tasks' });
const toasts = (page) => page.getByTestId('toast');

async function deleteSelected(page) {
    await bar(page).getByRole('button', { name: 'Delete the selected tasks' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
}

test('a parent and its subtask are deleted together, with Undo', async ({ page }) => {
    const step = unique('Step');
    const parent = await family(page, step);
    await page.goto('/all');
    await unfold(page, parent);

    await select(page, parent);
    const trash = bar(page).getByRole('button', { name: 'Delete the selected tasks' });
    await trash.focus();
    await page.keyboard.press('Enter');
    const confirmation = page.getByRole('alertdialog', { name: 'Delete 1 task?' });
    await expect(confirmation.locator('.modal__consequence')).toHaveText('1 subtask deleted too');
    await expect(confirmation.getByRole('button').last()).toHaveText('Delete task');
    await expect(confirmation.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Escape');
    await expect(confirmation).toHaveCount(0);
    await expect(bar(page)).toContainText('1 selected');
    await expect(trash).toBeFocused();
    await row(page, step).locator('.task-row__title').click();
    await bar(page).getByRole('button', { name: 'Delete the selected tasks' }).click();
    await expect(page.getByRole('alertdialog', { name: 'Delete 2 tasks?' }).locator('.modal__consequence')).toHaveCount(0);
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete 2 tasks' }).click();
    const deleted = toasts(page).filter({ hasText: '2 tasks deleted.' });
    await expect(deleted).toBeVisible();
    await expect(row(page, parent)).toHaveCount(0);
    await expect(row(page, step)).toHaveCount(0);
    await expect(page.locator('#main')).toBeFocused();
    await deleted.getByRole('button', { name: 'Undo' }).click();
    await expect(row(page, parent)).toContainText('0/1');
    await page.reload();
    await unfold(page, parent);

    await select(page, step, parent);
    await deleteSelected(page);
    await expect(row(page, parent)).toHaveCount(0);
    await page.reload();
    await unfold(page, parent);

    await select(page, parent, step);
    await deleteSelected(page);
    const sent = written(page, '', 2);
    await deleted.getByRole('button', { name: 'Close' }).click();
    await sent;
    await expect(toasts(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(row(page, parent)).toHaveCount(0);
    await expect(row(page, step)).toHaveCount(0);
});

const idOf = (page, title) => row(page, title).getAttribute('data-task');
const problem = (status, detail) => ({ status, contentType: 'application/problem+json', body: JSON.stringify({ detail }) });

test('a refused delete brings the tasks back, a task already gone does not', async ({ page }) => {
    const step = unique('Step');
    const parent = await family(page, step);
    const other = unique('Other');
    await page.getByLabel('New task').fill(other);
    await page.getByLabel('New task').press('Enter');
    await page.goto('/all');
    await unfold(page, parent);
    const [gone, refused] = [await idOf(page, parent), await idOf(page, other)];

    await page.route('**/api/tasks/*', (route) => (route.request().method() === 'DELETE' ? route.fulfill(problem(500, 'Nope.')) : route.fallback()));
    await select(page, parent, step);
    await deleteSelected(page);
    await toasts(page).getByRole('button', { name: 'Close' }).click();
    await expect(toasts(page)).toContainText('Applied to 0, failed for 2: Nope.');
    await expect(row(page, parent)).toContainText('0/1');
    await expect(row(page, step)).toBeVisible();
    await toasts(page).getByRole('button', { name: 'Close' }).click();

    await page.route(`**/api/tasks/${gone}`, (route) => route.fulfill(problem(404, 'Gone.')));
    await page.route(`**/api/tasks/${refused}`, (route) => route.fulfill(problem(500, 'Nope.')));
    await page.unroute('**/api/tasks/*');
    await select(page, parent, step, other);
    await deleteSelected(page);
    await toasts(page).getByRole('button', { name: 'Close' }).click();
    await expect(toasts(page)).toContainText('Applied to 2, failed for 1: Nope.');
    await expect(row(page, other)).toBeVisible();
    await expect(row(page, parent)).toHaveCount(0);
    await expect(row(page, step)).toHaveCount(0);
});

test('in ADHD mode a parent and its only subtask are completed and reopened together', async ({ page }) => {
    const step = unique('Step');
    const parent = await family(page, step);
    expect((await page.request.patch('/api/me/settings', { data: { adhdMode: true } })).ok()).toBeTruthy();
    await page.goto('/all');
    await unfold(page, parent);

    await select(page, parent, step);
    await bar(page).getByRole('button', { name: 'Complete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Continue' }).click();
    await expect(toasts(page)).toHaveCount(1);
    await expect(toasts(page)).toContainText('2 tasks');
    await toasts(page).getByRole('button', { name: 'Undo' }).click();
    await expect(row(page, parent)).toContainText('0/1');
    await page.reload();
    await unfold(page, parent);
    await expect(row(page, parent)).toContainText('0/1');
    await expect(row(page, step).getByRole('checkbox', { name: `Complete “${step}”` })).not.toBeChecked();
});

test('a parent and its subtask are moved and completed together', async ({ page }) => {
    const [first, second] = [unique('Step'), unique('Step')];
    const parent = await family(page, first, second);
    const project = unique('Beds');
    await page.locator('.shell__rail').getByRole('button', { name: 'New project' }).click();
    await page.getByRole('dialog').getByLabel('Name').fill(project);
    await page.getByRole('button', { name: 'Create project' }).click();
    await expect(page.getByRole('heading', { level: 1, name: project })).toBeVisible();
    await page.goto('/all');
    await unfold(page, parent);

    const held = await idOf(page, parent);
    await page.route(`**/api/tasks/${held}`, (route) => route.fulfill(problem(422, 'Nope.')));
    await select(page, first, parent);
    await bar(page).getByRole('button', { name: 'Move' }).click();
    await page.getByRole('menuitem', { name: project }).click();
    await expect(toasts(page).getByText('Applied to 0, failed for 2: Nope.')).toBeVisible();
    await page.unroute(`**/api/tasks/${held}`);

    await select(page, first, parent);
    await bar(page).getByRole('button', { name: 'Move' }).click();
    await page.getByRole('menuitem', { name: project }).click();
    await expect(toasts(page).getByText('Applied to 2 tasks.')).toBeVisible();

    await select(page, parent, first);
    await bar(page).getByRole('button', { name: 'Complete' }).click();
    await expect(toasts(page).getByText('Applied to 1, failed for 1')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Continue' }).click();
    await expect(row(page, parent)).toContainText('1/2');

    await page.reload();
    await unfold(page, parent);

    await select(page, parent, second);
    await bar(page).getByRole('button', { name: 'Complete' }).click();
    await expect(toasts(page)).toHaveText(['Applied to 2 tasks.']);
    await expect(row(page, parent)).toHaveCount(0);
});
