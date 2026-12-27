import { expect, test } from './support/test.js';
import { row, unique } from './support/session.js';
import { addStep, dismissCelebration, freshAccount, MIN_TOUCH_REM, newProject, newTask, openFocus, switchAdhdOn, touchHeight } from './support/adhd.js';

const subtaskSaved = (page) => page.waitForResponse((response) => response.url().endsWith('/subtasks') && response.request().method() === 'POST' && response.ok());
const completed = (page) => page.waitForResponse((response) => response.url().endsWith('/complete') && response.ok());
const CHIPS = ['Open the file', 'Gather what I need', 'Write one rough sentence', 'Send one message', 'Put it on my desk', 'Get my things out'];

async function openSmaller(page, title) {
    await row(page, title).getByRole('button', { name: `More actions for “${title}”` }).click();
    await page.getByRole('menuitem', { name: 'Make it smaller' }).click();
    return page.getByRole('dialog', { name: 'Make it smaller' });
}

async function setup(page, label = 'Report') {
    await freshAccount(page);
    await switchAdhdOn(page);
    await newProject(page, unique('Work'));
    const title = unique(label);
    const id = await newTask(page, title);
    return { title, id };
}

async function firstStepFromFocus(page, title) {
    await openFocus(page, title);
    await page.getByRole('button', { name: 'Make it smaller' }).click();
    const dialog = page.getByRole('dialog', { name: 'Make it smaller' });
    const saved = subtaskSaved(page);
    await dialog.getByRole('button', { name: 'Open the file' }).click();
    await saved;
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('.focus__step-title')).toHaveText('Open the file');
}

test.describe('Make it smaller', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    test('offered on a top-level task without open steps, never on a subtask, a parent with open steps or with the mode off', async ({ page }) => {
        await freshAccount(page);
        await newProject(page, unique('Work'));
        const title = unique('Report');
        const step = unique('Outline');
        await newTask(page, title);
        const projectUrl = page.url();
        const menu = (target) => row(page, target).getByRole('button', { name: `More actions for “${target}”` });

        await menu(title).click();
        await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
        await expect(page.getByRole('menuitem', { name: 'Make it smaller' })).toHaveCount(0);
        await page.keyboard.press('Escape');

        await switchAdhdOn(page);
        await page.goto(projectUrl);
        await menu(title).click();
        await expect(page.getByRole('menuitem').nth(1)).toHaveText('Make it smaller');
        expect(await touchHeight(page, page.getByRole('menuitem').nth(1))).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
        await page.keyboard.press('Escape');

        await addStep(page, title, step);
        await menu(title).click();
        await expect(page.getByRole('menuitem', { name: 'Make it smaller' })).toHaveCount(0);
        await page.keyboard.press('Escape');

        const subtask = page.locator('.task-list__subtasks .task-row', { hasText: step });
        await subtask.getByRole('button', { name: `More actions for “${step}”` }).click();
        await expect(page.getByRole('menuitem', { name: 'Make it smaller' })).toHaveCount(0);
    });

    test('a chip makes the first step and Enter chains the next ones', async ({ page }) => {
        const { title } = await setup(page);
        const dialog = await openSmaller(page, title);

        await expect(dialog.getByRole('button', { name: 'Open the file' })).toBeFocused();
        for (const chip of CHIPS) expect(await touchHeight(page, dialog.getByRole('button', { name: chip }))).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
        await expect(dialog.getByText("What's the very first step?")).toBeVisible();

        let saved = subtaskSaved(page);
        await dialog.getByRole('button', { name: 'Gather what I need' }).click();
        await saved;
        await expect(row(page, title).locator('.task-row__folder')).toContainText('0/1');
        await expect(dialog.getByRole('button', { name: 'Open the file' })).toHaveCount(0);
        await expect(dialog.getByLabel('And then?')).toBeFocused();

        for (const next of ['Find the receipts', 'Scan them']) {
            saved = subtaskSaved(page);
            await dialog.getByLabel('And then?').fill(next);
            await dialog.getByLabel('And then?').press('Enter');
            await saved;
            await expect(dialog.locator('ol li', { hasText: next })).toBeVisible();
        }
        await expect(dialog.locator('ol li')).toHaveText(['Gather what I need', 'Find the receipts', 'Scan them']);
        expect(await touchHeight(page, dialog.getByRole('button', { name: 'Add' }))).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
        expect(await touchHeight(page, dialog.getByRole('button', { name: 'Done' }))).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);

        await dialog.getByRole('button', { name: 'Done' }).click();
        await expect(dialog).toBeHidden();
        const steps = page.locator('.task-list__subtasks .task-row');
        await expect(steps.nth(0)).toContainText('Gather what I need');
        await expect(steps.nth(1)).toContainText('Find the receipts');
        await expect(steps.nth(2)).toContainText('Scan them');
        await expect(row(page, title).locator('.task-row__folder')).toContainText('0/3');
    });

    test('five steps per opening, then it says that is plenty', async ({ page }) => {
        const { title } = await setup(page);
        const dialog = await openSmaller(page, title);

        let saved = subtaskSaved(page);
        await dialog.getByRole('button', { name: 'Open the file' }).click();
        await saved;
        for (const next of ['Two', 'Three', 'Four', 'Five']) {
            saved = subtaskSaved(page);
            await dialog.getByLabel('And then?').fill(next);
            await dialog.getByLabel('And then?').press('Enter');
            await saved;
            await expect(dialog.locator('ol li', { hasText: next })).toBeVisible();
        }

        await expect(dialog.getByText("That's plenty. Start with the first one.")).toBeVisible();
        await expect(dialog.getByRole('textbox')).toHaveCount(0);
        await expect(dialog.locator('ol li')).toHaveCount(5);
        await expect(dialog.getByRole('button', { name: 'Done' })).toBeFocused();
    });

    test('Add waits for text and a failed save keeps it', async ({ page }) => {
        const { title } = await setup(page);
        const dialog = await openSmaller(page, title);
        const field = dialog.getByLabel("What's the very first step?");

        await expect(dialog.getByRole('button', { name: 'Add' })).toBeDisabled();
        await field.fill('   ');
        await expect(dialog.getByRole('button', { name: 'Add' })).toBeDisabled();

        await page.route('**/api/tasks/*/subtasks', (route) => route.abort());
        await field.fill('Call the vet');
        await field.press('Enter');
        await expect(page.getByTestId('toast')).toBeVisible();
        await expect(field).toHaveValue('Call the vet');
        await expect(dialog.locator('ol')).toHaveCount(0);

        await page.unroute('**/api/tasks/*/subtasks');
        const saved = subtaskSaved(page);
        await field.press('Enter');
        await saved;
        await expect(dialog.locator('ol li')).toHaveText(['Call the vet']);
    });

    test('keyboard reaches every control and Esc closes', async ({ page }) => {
        const { title } = await setup(page);
        const dialog = await openSmaller(page, title);

        for (const chip of CHIPS) {
            await expect(dialog.getByRole('button', { name: chip })).toBeFocused();
            await page.keyboard.press('Tab');
        }
        const field = dialog.getByLabel("What's the very first step?");
        await expect(field).toBeFocused();
        await field.fill('Plan it');
        await page.keyboard.press('Tab');
        await expect(dialog.getByRole('button', { name: 'Add' })).toBeFocused();
        const saved = subtaskSaved(page);
        await page.keyboard.press('Enter');
        await saved;
        await expect(dialog.getByLabel('And then?')).toBeFocused();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await expect(dialog.getByRole('button', { name: 'Done' })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
    });

    test('the Focus screen adds the next step without a reload; a focused subtask has no button', async ({ page }) => {
        const { title } = await setup(page, 'Taxes');
        await openFocus(page, title);
        const smaller = page.getByRole('button', { name: 'Make it smaller' });
        await expect(smaller).toBeVisible();
        expect(await touchHeight(page, smaller)).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
        await smaller.click();

        const dialog = page.getByRole('dialog', { name: 'Make it smaller' });
        const saved = subtaskSaved(page);
        await dialog.getByRole('button', { name: 'Open the file' }).click();
        const { data } = await (await saved).json();
        await dialog.getByRole('button', { name: 'Done' }).click();

        await expect(page.locator('.focus__step-title')).toHaveText('Open the file');
        await expect(page.getByText('0 / 1 step done')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Make it smaller' })).toHaveCount(0);

        await page.goto(`/focus/${data.id}`);
        await expect(page.getByRole('heading', { level: 1, name: 'Open the file' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Make it smaller' })).toHaveCount(0);
    });

    test('the last step asks first; Yes completes the step and the task', async ({ page }) => {
        const { title } = await setup(page, 'Taxes');
        await firstStepFromFocus(page, title);

        const writes = [];
        page.on('request', (request) => request.url().includes('/api/') && request.method() !== 'GET' && writes.push(request.url()));
        await page.getByRole('button', { name: 'Step done' }).click();
        await expect(page.getByText(`That was the last step. Is “${title}” done?`)).toBeVisible();
        const yes = page.getByRole('button', { name: "Yes, it's done" });
        await expect(yes).toBeFocused();
        expect(await touchHeight(page, yes)).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
        expect(await touchHeight(page, page.getByRole('button', { name: 'Not yet' }))).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
        await expect(page.getByRole('button', { name: 'Step done' })).toBeDisabled();
        expect(writes).toEqual([]);

        await page.reload();
        await expect(page.locator('.focus__step-title')).toHaveText('Open the file');
        await expect(page.getByText('That was the last step.')).toHaveCount(0);

        await page.getByRole('button', { name: 'Step done' }).click();
        const done = completed(page);
        await page.getByRole('button', { name: "Yes, it's done" }).click();
        await done;
        await dismissCelebration(page);
        await expect(page.locator('.empty-state__title', { hasText: `“${title}” is done` })).toBeVisible();
    });

    test('Not yet completes the pending step once the next one is added, and closing changes nothing', async ({ page }) => {
        const { title } = await setup(page, 'Taxes');
        await firstStepFromFocus(page, title);

        const writes = [];
        page.on('request', (request) => request.url().includes('/api/') && request.method() === 'POST' && request.url().endsWith('/complete') && writes.push(request.url()));
        await page.getByRole('button', { name: 'Step done' }).click();
        await page.getByRole('button', { name: 'Not yet' }).click();
        const dialog = page.getByRole('dialog', { name: 'Make it smaller' });
        await expect(dialog.getByText("What's the next step?")).toBeVisible();
        await dialog.getByRole('button', { name: 'Close' }).click();
        await expect(dialog).toBeHidden();
        await expect(page.getByText('That was the last step.')).toHaveCount(0);
        expect(writes).toEqual([]);
        await expect(page.locator('.focus__step-title')).toHaveText('Open the file');

        await page.getByRole('button', { name: 'Step done' }).click();
        await page.getByRole('button', { name: 'Not yet' }).click();
        await expect(dialog).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeFocused();
        await expect(page.locator('.focus__step-title')).toHaveText('Open the file');

        await page.getByRole('button', { name: 'Step done' }).click();
        await page.getByRole('button', { name: 'Not yet' }).click();
        const saved = subtaskSaved(page);
        const done = completed(page);
        await dialog.getByRole('button', { name: 'Write one rough sentence' }).click();
        await saved;
        await done;
        await dismissCelebration(page);
        await dialog.getByRole('button', { name: 'Done' }).click();
        await expect(page.locator('.focus__step-title')).toHaveText('Write one rough sentence');
        await expect(page.getByText('1 / 2 steps done')).toBeVisible();
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    });

    test('the timer Done on the last step clears the timer whatever the answer', async ({ page }) => {
        await page.clock.install();
        const { title } = await setup(page, 'Taxes');
        await firstStepFromFocus(page, title);

        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        await page.clock.fastForward('05:01');
        await expect(page.locator('.focus-timer__over')).toBeVisible();
        await page.locator('.focus-timer__over').getByRole('button', { name: 'Step done' }).click();
        await expect(page.getByText('That was the last step.')).toBeVisible();
        await expect(page.locator('.focus-timer__over')).toHaveCount(0);
        expect(await page.evaluate(() => localStorage.getItem('mossydew.focus'))).toBeNull();

        await page.getByRole('button', { name: 'Not yet' }).click();
        const dialog = page.getByRole('dialog', { name: 'Make it smaller' });
        const saved = subtaskSaved(page);
        const done = completed(page);
        await dialog.getByRole('button', { name: 'Write one rough sentence' }).click();
        await saved;
        await done;
        await dismissCelebration(page);
        await dialog.getByRole('button', { name: 'Done' }).click();
        await expect(page.locator('.focus__step-title')).toHaveText('Write one rough sentence');
        await expect(page.locator('.focus-timer__over')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Keep going' })).toHaveCount(0);
    });

    test('French chips create French titles', async ({ page }) => {
        const { title } = await setup(page);
        await page.evaluate(() => fetch('/api/me/settings', { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ language: 'fr' }) }));
        await page.reload();

        await row(page, title).getByRole('button', { name: `Plus d’options pour « ${title} »` }).click();
        await page.getByRole('menuitem', { name: 'Découper en petits pas' }).click();
        const dialog = page.getByRole('dialog', { name: 'Découper en petits pas' });
        const saved = subtaskSaved(page);
        await dialog.getByRole('button', { name: 'Rassembler ce qu’il me faut' }).click();
        await saved;
        await dialog.getByRole('button', { name: 'Terminé' }).click();
        await expect(page.locator('.task-list__subtasks .task-row')).toContainText('Rassembler ce qu’il me faut');
    });
});
