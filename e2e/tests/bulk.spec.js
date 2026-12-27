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

    await select(page, parent, step);
    await deleteSelected(page);
    const deleted = toasts(page).filter({ hasText: '2 tasks deleted.' });
    await expect(deleted).toBeVisible();
    await expect(row(page, parent)).toHaveCount(0);
    await expect(row(page, step)).toHaveCount(0);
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
