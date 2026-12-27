import { expect, test } from './support/test.js';
import { freshAccount, seedTask } from './support/adhd.js';
import { row } from './support/session.js';

test.beforeEach(async ({ page }) => {
    await freshAccount(page);
});

test('deleting a task gives the keyboard focus to the same button of the next one, and a closed editor to its opener', async ({ page }) => {
    for (const title of ['Fern', 'Moss', 'Lichen']) await seedTask(page, title, { plan: 'today' });
    await page.goto('/');
    const title = (task) => row(page, task).getByRole('button', { name: task, exact: true });
    const editor = page.getByRole('dialog', { name: 'Edit task' });

    await title('Fern').press('Enter');
    await expect(editor).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(title('Fern')).toBeFocused();

    await page.keyboard.press('Enter');
    await editor.getByRole('button', { name: 'Delete task' }).press('Enter');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).press('Enter');
    await expect(row(page, 'Fern')).toHaveCount(0);
    await expect(page.locator('.task-row__title:focus')).toHaveCount(1);
});

test('adding a task with the button gives the focus back to the field', async ({ page }) => {
    await page.getByLabel('New task').fill('Water the moss');
    await page.getByRole('button', { name: 'Add', exact: true }).press('Enter');

    await expect(row(page, 'Water the moss')).toBeVisible();
    await expect(page.getByLabel('New task')).toBeFocused();
});

test('a button that saves keeps the focus and ignores a second press', async ({ page }) => {
    let sent = 0;
    let answer;
    const answered = new Promise((resolve) => { answer = resolve; });
    await page.route('**/api/projects', async (route) => {
        if (route.request().method() !== 'POST') return route.fallback();
        sent += 1;
        await answered;
        return route.fallback();
    });
    await page.locator('.shell__rail').getByRole('button', { name: 'New project' }).click();
    await page.getByRole('dialog').getByLabel('Name').fill('Rockery');
    const create = page.getByRole('button', { name: 'Create project' });

    await create.press('Enter');
    await expect(create).toBeDisabled();
    await expect(create).toBeFocused();
    await create.press('Enter');
    answer();

    await expect(page.getByRole('heading', { level: 1, name: 'Rockery' })).toBeVisible();
    expect(sent).toBe(1);
});

test('a link to another page keeps the focus, and a click on nothing lets it go for good', async ({ page }) => {
    const id = await seedTask(page, 'Prune', { plan: 'today' });
    await page.goto('/');
    await row(page, 'Prune').focus();
    await page.getByRole('heading', { level: 1 }).click();
    await page.request.delete(`/api/tasks/${id}`);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(row(page, 'Prune')).toHaveCount(0);
    await expect(page.getByRole('main').locator('button:focus, a:focus')).toHaveCount(0);

    expect((await page.request.post('/api/projects', { data: { name: 'Rockery', color: 'moss' } })).ok()).toBeTruthy();
    await page.goto('/projects');
    await page.getByRole('main').getByRole('link', { name: /Rockery/ }).press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Rockery' })).toBeVisible();
    await expect(page.getByRole('main')).toBeFocused();
});
