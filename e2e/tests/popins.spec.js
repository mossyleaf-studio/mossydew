import { expect, test } from './support/test.js';
import { freshAccount, seedStep, seedTask, touchHeight } from './support/adhd.js';
import { row, unique } from './support/session.js';

const SIZES = [{ width: 1440, height: 900 }, { width: 390, height: 844 }];

async function openEditor(page, data = {}) {
    await freshAccount(page);
    const title = unique('Long task');
    const id = await seedTask(page, title, { plan: 'today', ...data });
    for (let index = 0; index < 12; index += 1) await seedStep(page, id, `Step ${index + 1}`);
    await page.goto('/');
    await row(page, title).getByRole('button', { name: title, exact: true }).click();
    const editor = page.getByRole('dialog', { name: 'Edit task' });
    await expect(editor.getByText('Step 12')).toBeVisible();
    return { editor, title };
}

const question = (page) => page.getByRole('alertdialog', { name: 'Leave without saving?' });

for (const viewport of SIZES) {
    test(`Save stays in view on a long task at ${viewport.width}px`, async ({ page }) => {
        await page.setViewportSize(viewport);
        const { editor, title } = await openEditor(page);

        await expect(editor.getByRole('button', { name: 'Save changes' })).toBeInViewport({ ratio: 1 });
        await expect(editor.getByRole('button', { name: 'Delete task' })).toBeInViewport({ ratio: 1 });
        await expect(editor).toHaveAccessibleDescription(title);
        expect(await editor.locator('.modal__body').evaluate((body) => body.scrollHeight > body.clientHeight)).toBe(true);
        expect(await editor.evaluate((panel) => panel.scrollHeight <= panel.clientHeight)).toBe(true);
        for (const name of ['Delete task', 'Cancel', 'Save changes']) expect(await touchHeight(page, editor.getByRole('button', { name }))).toBeGreaterThanOrEqual(2.74);

        await editor.getByLabel('Title').fill('Changed');
        await page.keyboard.press('Escape');
        if (viewport.width <= 768) {
            for (const name of ['Keep editing', 'Discard changes']) expect(await touchHeight(page, question(page).getByRole('button', { name }))).toBeGreaterThanOrEqual(2.74);
        }
    });
}

const ROUTES = {
    Escape: (page) => page.keyboard.press('Escape'),
    'the close button': (page, editor) => editor.getByRole('button', { name: 'Close' }).click(),
    Cancel: (page, editor) => editor.getByRole('button', { name: 'Cancel' }).click(),
    'a click outside': (page) => page.mouse.click(10, 10),
};

for (const [route, leave] of Object.entries(ROUTES)) {
    test(`leaving a changed task by ${route} asks first`, async ({ page }) => {
        const { editor, title } = await openEditor(page);
        await editor.getByLabel('Title').fill('Not saved yet');

        await leave(page, editor);
        await expect(question(page)).toContainText(`What you typed in “${title}” will be lost.`);
        await expect(question(page).getByRole('button', { name: 'Keep editing' })).toBeFocused();
        await expect(question(page).getByRole('button', { name: 'Keep editing' })).toHaveClass(/button--ghost/);
        await question(page).getByRole('button', { name: 'Keep editing' }).click();
        await expect(editor.getByLabel('Title')).toHaveValue('Not saved yet');

        await leave(page, editor);
        await question(page).getByRole('button', { name: 'Discard changes' }).click();
        await expect(editor).toBeHidden();
        await row(page, title).getByRole('button', { name: title, exact: true }).click();
        await expect(editor.getByLabel('Title')).toHaveValue(title);
        await leave(page, editor);
        await expect(editor).toBeHidden();
    });
}

test('a value put back closes at once, a subtask not added asks, and opening a subtask asks first', async ({ page }) => {
    const { editor, title } = await openEditor(page);

    await editor.getByLabel('New subtask').fill('Typed');
    await page.keyboard.press('Escape');
    await question(page).getByRole('button', { name: 'Keep editing' }).click();
    await editor.getByRole('button', { name: 'Step 1', exact: true }).click();
    await question(page).getByRole('button', { name: 'Discard changes' }).click();
    await expect(editor).toHaveAccessibleDescription('Step 1');
    await editor.getByLabel('Title').fill('Other');
    await editor.getByLabel('Title').fill('Step 1');
    await page.keyboard.press('Escape');
    await expect(editor).toBeHidden();
    await expect(row(page, title)).toBeVisible();
});

test('a failed save keeps the form, and closing its message asks nothing', async ({ page }) => {
    const { editor } = await openEditor(page);
    await page.route('**/api/tasks/*', (route) => (route.request().method() === 'PATCH' ? route.fulfill({ status: 500, contentType: 'application/problem+json', body: '{"detail":"Boom"}' }) : route.fallback()));
    await editor.getByLabel('Title').fill('Kept');
    await editor.getByRole('button', { name: 'Save changes' }).click();
    const toast = page.getByTestId('toast');
    await expect(toast).toBeVisible();

    await toast.locator('.toast__close').click();

    await expect(toast).toBeHidden();
    await expect(editor.getByLabel('Title')).toHaveValue('Kept');
    await expect(question(page)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await question(page).getByRole('button', { name: 'Discard changes' }).click();
});

test('a failed delete keeps the changed form', async ({ page }) => {
    const { editor } = await openEditor(page);
    await page.route('**/api/tasks/*', (route) => (route.request().method() === 'DELETE' ? route.fulfill({ status: 500, contentType: 'application/problem+json', body: '{"detail":"Boom"}' }) : route.fallback()));
    await editor.getByLabel('Notes').fill('Kept notes');
    await editor.getByRole('button', { name: 'Delete task' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();

    await expect(page.getByTestId('toast')).toBeVisible();
    await expect(editor.getByLabel('Notes')).toHaveValue('Kept notes');
    await page.getByTestId('toast').locator('.toast__close').click();
    await editor.getByRole('button', { name: 'Close' }).click();
    await question(page).getByRole('button', { name: 'Discard changes' }).click();
});

test('the pop-in stays above an on-screen keyboard', async ({ page }) => {
    await page.addInitScript(() => {
        const viewport = Object.assign(new EventTarget(), { width: window.innerWidth, height: null, offsetLeft: 0, offsetTop: 0, pageLeft: 0, pageTop: 0, scale: 1 });
        let height = null;
        Object.defineProperty(viewport, 'height', { get: () => height ?? window.innerHeight });
        viewport.shrink = (value) => {
            height = value;
            viewport.dispatchEvent(new Event('resize'));
        };
        Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
    });
    await page.setViewportSize(SIZES[1]);
    const { editor } = await openEditor(page);
    const bottom = async () => {
        const box = await editor.boundingBox();
        return Math.round(box.y + box.height);
    };

    await editor.getByLabel('New subtask').focus();
    await page.evaluate(() => window.visualViewport.shrink(500));
    await expect.poll(bottom).toBeLessThanOrEqual(500);
    await expect(editor.getByRole('button', { name: 'Save changes' })).toBeInViewport({ ratio: 1 });
    await expect(editor.getByLabel('New subtask')).toBeInViewport();

    await page.evaluate(() => window.visualViewport.shrink(null));
    await expect.poll(bottom).toBe(844);
});

test('the brain dump keeps its draft without asking', async ({ page }) => {
    await freshAccount(page);
    expect((await page.request.patch('/api/me/settings', { data: { adhdMode: true } })).ok()).toBeTruthy();
    await page.goto('/');
    const open = page.getByRole('button', { name: 'Brain dump' });
    const dialog = page.getByRole('dialog', { name: 'Brain dump' });
    await open.click();
    await dialog.getByLabel('Your thoughts').fill('Half a thought');

    await dialog.getByRole('button', { name: 'Cancel' }).click();

    await expect(dialog).toBeHidden();
    await expect(question(page)).toHaveCount(0);
    await open.click();
    await expect(dialog.getByLabel('Your thoughts')).toHaveValue('Half a thought');
});

test('deleting a task says which subtasks go and that it stops repeating', async ({ page }) => {
    await freshAccount(page);
    const id = await seedTask(page, 'Water', { plan: 'today' });
    const response = await page.request.patch(`/api/tasks/${id}`, { data: { title: 'Water', notes: null, projectId: null, dueOn: null, recurrence: { interval: 1, unit: 'week' } } });
    expect(response.ok()).toBeTruthy();
    await page.goto('/');
    await page.getByRole('button', { name: 'Water', exact: true }).click();
    const editor = page.getByRole('dialog', { name: 'Edit task' });
    const confirmation = page.getByRole('alertdialog', { name: 'Delete “Water”?' });

    await editor.getByRole('button', { name: 'Delete task' }).click();
    await expect(confirmation.locator('.modal__consequence')).toHaveText('No more repeats');
    await expect(confirmation.locator('.modal__question')).toHaveText('The task is removed for good; XP already earned is kept.');
    await confirmation.getByRole('button', { name: 'Cancel' }).click();

    await editor.getByLabel('New subtask').fill('Fill the can');
    await editor.getByLabel('New subtask').press('Enter');
    await expect(editor.locator('.subtasks__item')).toHaveCount(1);
    await editor.getByRole('button', { name: 'Delete task' }).click();
    await expect(confirmation.locator('.modal__consequence')).toHaveText('1 subtask deleted too · no more repeats');
});
