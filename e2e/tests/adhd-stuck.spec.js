import { expect, test } from './support/test.js';
import { row, unique } from './support/session.js';
import { freshAccount, MIN_TOUCH_REM, parisDay, seedCardFirst, seedStep, seedTask as seed, switchAdhdOn, touchHeight } from './support/adhd.js';

const bar = (page) => page.locator('.focus-timer__bar');
const subtaskSaved = (page) => page.waitForResponse((response) => response.url().endsWith('/subtasks') && response.request().method() === 'POST' && response.ok());

async function setup(page, data = { plan: 'today' }) {
    await freshAccount(page);
    await switchAdhdOn(page);
    await seedCardFirst(page);
    const title = unique('Report');
    const id = await seed(page, title, data);
    await page.goto('/');
    return { title, id };
}

async function openStuck(page, id) {
    await page.goto(`/focus/${id}`);
    await page.getByRole('button', { name: "I'm stuck" }).click();
    return page.getByRole('dialog', { name: "I'm stuck" });
}

test.describe("I'm stuck on a phone", () => {
    test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

    test('closing a message keeps the sheet open on the day choices', async ({ page }) => {
        const { id } = await setup(page);
        await page.route('**/api/tasks/*/plan', (route) => route.fulfill({ status: 500 }));
        const stuck = await openStuck(page, id);
        await stuck.getByRole('button', { name: 'Not today' }).tap();
        const tomorrow = stuck.getByRole('button', { name: 'Tomorrow' });
        await tomorrow.tap();
        const toast = page.getByTestId('toast');
        await toast.locator('.toast__close').tap();

        await expect(toast).toHaveCount(0);
        await expect(stuck.locator('.stuck-sheet__lead')).toContainText('come back?');
        await page.unroute('**/api/tasks/*/plan');
        await tomorrow.tap();
        await expect(page).toHaveURL('/');
    });
});

test.describe("I'm stuck", () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    test('offers five options next to Make it smaller', async ({ page }) => {
        const { id } = await setup(page);
        await page.goto(`/focus/${id}`);
        const stuck = page.getByRole('button', { name: "I'm stuck" });
        const smaller = page.getByRole('button', { name: 'Make it smaller' });
        expect((await stuck.boundingBox()).y).toBe((await smaller.boundingBox()).y);
        expect(await touchHeight(page, stuck)).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);

        await stuck.click();
        const dialog = page.getByRole('dialog', { name: "I'm stuck" });
        await expect(dialog.getByText("What's in the way?")).toBeVisible();
        await expect(dialog.locator('.stuck-sheet__option .option-card__title')).toHaveText(["It's too big", "I don't know where to start", "It's boring", 'It feels scary or uncomfortable', 'Not today']);
        for (const option of await dialog.locator('.stuck-sheet__option').all()) {
            await expect(option).toHaveClass(/option-card/);
            expect(await touchHeight(page, option)).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
        }
    });

    test('too big and where to start open the first-step sheet', async ({ page }) => {
        const { id } = await setup(page);
        const stuck = await openStuck(page, id);
        await stuck.getByRole('button', { name: "It's too big" }).click();
        await expect(stuck).toBeHidden();
        const dialog = page.getByRole('dialog', { name: 'Make it smaller' });
        await expect(dialog.getByText("What's the very first step?")).toBeVisible();
        const saved = subtaskSaved(page);
        await dialog.getByRole('button', { name: 'Open the file' }).click();
        await saved;
        await dialog.getByRole('button', { name: 'Done' }).click();
        await expect(page.locator('.focus__step-title')).toHaveText('Open the file');

        const other = await seed(page, unique('Taxes'), { plan: 'today' });
        const again = await openStuck(page, other);
        await again.getByRole('button', { name: "I don't know where to start" }).click();
        await expect(page.getByRole('dialog', { name: 'Make it smaller' })).toBeVisible();
    });

    test('one merged option when it cannot be split, on a Next step card and on a focused step', async ({ page }) => {
        const { id } = await setup(page);
        const step = unique('Outline');
        const stepId = await seedStep(page, id, step);
        for (const target of [id, stepId]) {
            const stuck = await openStuck(page, target);
            await expect(stuck.locator('.stuck-sheet__option .option-card__title')).toHaveText(['Too big, or no idea where to start', "It's boring", 'It feels scary or uncomfortable', 'Not today']);
            const lost = stuck.getByRole('button', { name: 'Too big, or no idea where to start' });
            await expect(lost).toContainText(`Just 5 minutes on “${step}”`);
            await lost.click();
            await expect(bar(page)).toHaveAttribute('aria-valuetext', /5 min left, until \d{1,2}:\d{2}/);
        }
    });

    test('boring always starts exactly five minutes and replaces another timer', async ({ page }) => {
        const { id } = await setup(page);
        const other = await seed(page, unique('Other'), { plan: 'today' });
        await page.goto(`/focus/${other}`);
        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        await expect(bar(page)).toBeVisible();

        await page.goto(`/focus/${id}`);
        await page.locator('.focus-timer__length', { hasText: '15 min' }).click();
        await page.getByRole('button', { name: "I'm stuck" }).click();
        await page.getByRole('button', { name: "It's boring" }).click();
        await expect(bar(page)).toHaveAttribute('aria-valuetext', /5 min left/);
        await expect(page.locator('.focus-timer__cheer')).toHaveText('Just 5 minutes, then you can stop.');
        expect(JSON.parse(await page.evaluate(() => localStorage.getItem('mossydew.focus')))).toMatchObject({ taskId: id, minutes: 5 });
    });

    test('scary: one reframe, Back, smallest step, Stop for now', async ({ page }) => {
        const { id, title } = await setup(page);
        const writes = [];
        page.on('request', (request) => request.url().includes('/api/') && request.method() !== 'GET' && writes.push(request.url()));
        const stuck = await openStuck(page, id);
        const scary = stuck.getByRole('button', { name: 'It feels scary or uncomfortable' });

        await scary.click();
        await expect(stuck.getByText("You don't need to feel comfortable to start. A clumsy first step still counts.")).toBeVisible();
        await expect(stuck.getByText('Done for now is fine.')).toBeVisible();
        await stuck.getByRole('button', { name: 'Back' }).click();
        await expect(stuck.locator('.stuck-sheet__option')).toHaveCount(5);
        await expect(scary).toBeFocused();

        await scary.click();
        await stuck.getByRole('button', { name: 'Find the smallest step' }).click();
        const steps = page.getByRole('dialog', { name: 'Make it smaller' });
        await expect(steps).toBeVisible();
        await steps.getByRole('button', { name: 'Close' }).click();
        await expect(page.getByRole('button', { name: "I'm stuck" })).toBeFocused();

        await page.getByRole('button', { name: "I'm stuck" }).click();
        await page.getByRole('button', { name: 'It feels scary or uncomfortable' }).click();
        await page.getByRole('button', { name: 'Stop for now' }).click();
        await expect(page).toHaveURL('/');
        await expect(row(page, title)).toBeVisible();
        expect(writes).toEqual([]);
    });

    test('scary on a step or a Next step card starts five minutes without opening Make it smaller', async ({ page }) => {
        const { id } = await setup(page);
        const stepId = await seedStep(page, id, unique('Outline'));
        for (const target of [id, stepId]) {
            const stuck = await openStuck(page, target);
            await stuck.getByRole('button', { name: 'It feels scary or uncomfortable' }).click();
            await stuck.getByRole('button', { name: 'Just 5 minutes' }).click();
            await expect(bar(page)).toHaveAttribute('aria-valuetext', /5 min left/);
            await expect(page.getByRole('dialog', { name: 'Make it smaller' })).toHaveCount(0);
        }
    });

    test('Not today: tomorrow and next week leave Today for good', async ({ page }) => {
        const { id, title } = await setup(page);
        const second = unique('Second');
        const secondId = await seed(page, second, { plan: 'today' });

        const first = await openStuck(page, id);
        await first.getByRole('button', { name: 'Not today' }).click();
        await first.getByRole('button', { name: 'Tomorrow' }).click();
        await expect(page.getByText('Moved to tomorrow. Nothing lost.').first()).toBeVisible();
        await expect(page).toHaveURL('/');
        await expect(row(page, title)).toHaveCount(0);
        await page.reload();
        await expect(row(page, title)).toHaveCount(0);

        const sheet = await openStuck(page, secondId);
        await sheet.getByRole('button', { name: 'Not today' }).click();
        await sheet.getByRole('button', { name: 'Next week' }).click();
        await expect(page.getByText('Moved to next week. Nothing lost.').first()).toBeVisible();
        await expect(page).toHaveURL('/');
        await expect(row(page, second)).toHaveCount(0);
        await page.reload();
        await expect(row(page, second)).toHaveCount(0);
    });

    test('Not today carries the open steps', async ({ page }) => {
        const { id, title } = await setup(page);
        const step = unique('Outline');
        await seedStep(page, id, step);
        await page.goto('/');
        await expect(page.locator('.task-row', { hasText: step })).toBeVisible();

        const stuck = await openStuck(page, id);
        await stuck.getByRole('button', { name: 'Not today' }).click();
        await stuck.getByRole('button', { name: 'Tomorrow' }).click();
        await expect(page).toHaveURL('/');
        await expect(row(page, title)).toHaveCount(0);
        await expect(page.locator('.task-row', { hasText: step })).toHaveCount(0);
    });

    test('a focused step asks about its parent', async ({ page }) => {
        const { id, title } = await setup(page);
        const step = unique('Outline');
        const stepId = await seedStep(page, id, step);

        const stuck = await openStuck(page, stepId);
        await stuck.getByRole('button', { name: 'Not today' }).click();
        await expect(stuck.getByText(`When should “${title}” come back?`)).toBeVisible();
        await expect(stuck.getByText('Its open steps move with it.')).toBeVisible();
        await expect(stuck.getByRole('button', { name: 'No day for now' })).toHaveCount(0);
        await stuck.getByRole('button', { name: 'Tomorrow' }).click();
        await expect(page).toHaveURL('/');
        await expect(row(page, title)).toHaveCount(0);
        await expect(page.locator('.task-row', { hasText: step })).toHaveCount(0);
    });

    test('No day for now only when it takes the task out of Today', async ({ page }) => {
        const { id, title } = await setup(page);
        const stuck = await openStuck(page, id);
        await stuck.getByRole('button', { name: 'Not today' }).click();
        await stuck.getByRole('button', { name: 'No day for now' }).click();
        await expect(page.getByText('No day for it now. Nothing lost.').first()).toBeVisible();
        await expect(page).toHaveURL('/');
        await expect(row(page, title)).toHaveCount(0);

        for (const offset of [0, -1]) {
            const due = await seed(page, unique('Due'), { plan: 'today', dueOn: parisDay(offset) });
            const sheet = await openStuck(page, due);
            await sheet.getByRole('button', { name: 'Not today' }).click();
            await expect(sheet.getByRole('button', { name: 'Tomorrow' })).toBeVisible();
            await expect(sheet.getByRole('button', { name: 'Next week' })).toBeVisible();
            await expect(sheet.getByRole('button', { name: 'No day for now' })).toHaveCount(0);
        }
    });

    test('a failed plan keeps the sheet on Not today', async ({ page }) => {
        const { id } = await setup(page);
        await page.route('**/api/tasks/*/plan', (route) => route.fulfill({ status: 500 }));
        const stuck = await openStuck(page, id);
        await stuck.getByRole('button', { name: 'Not today' }).click();
        await stuck.getByRole('button', { name: 'Tomorrow' }).click();
        await expect(page.getByTestId('toast')).toBeVisible();
        await expect(stuck.locator('.stuck-sheet__lead')).toContainText('come back?');
        await expect(stuck.getByRole('button', { name: 'Tomorrow' })).toBeEnabled();
        await expect(stuck.getByRole('button', { name: 'Tomorrow' })).toBeFocused();
        await expect(page).toHaveURL(`/focus/${id}`);
    });

    test('B1: Not today locks the sheet while it saves', async ({ page }) => {
        const { id } = await setup(page);
        let release;
        const gate = new Promise((resolve) => { release = resolve; });
        await page.route('**/api/tasks/*/plan', async (route) => {
            await gate;
            await route.continue();
        });
        const stuck = await openStuck(page, id);
        await stuck.getByRole('button', { name: 'Not today' }).click();
        const tomorrow = stuck.getByRole('button', { name: 'Tomorrow' });
        for (const choice of await stuck.locator('.stuck-sheet__choice').all()) {
            await expect(choice).toHaveClass(/option-card/);
            expect(await touchHeight(page, choice)).toBeGreaterThanOrEqual(3.5 - 0.01);
        }
        await tomorrow.click();

        await expect(stuck.getByRole('button', { name: 'Close' })).toBeDisabled();
        await expect(tomorrow).toHaveAttribute('aria-busy', 'true');
        await page.keyboard.press('Escape');
        await page.mouse.click(5, 5);
        await expect(stuck).toBeVisible();

        release();
        await expect(page).toHaveURL('/');
        await expect(page.getByText('Moved to tomorrow. Nothing lost.').first()).toBeVisible();
    });

    test('keyboard focus', async ({ page }) => {
        const { id } = await setup(page);
        await page.goto(`/focus/${id}`);
        const stuck = page.getByRole('button', { name: "I'm stuck" });
        await stuck.focus();
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', { name: "I'm stuck" });
        await expect(dialog.getByRole('button', { name: "It's too big" })).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(stuck).toBeFocused();

        await stuck.click();
        await dialog.getByRole('button', { name: 'It feels scary or uncomfortable' }).click();
        await expect(dialog.locator('.stuck-sheet__lead')).toBeFocused();
        await dialog.getByRole('button', { name: 'Back' }).click();
        await expect(dialog.getByRole('button', { name: 'It feels scary or uncomfortable' })).toBeFocused();
    });

    test('French', async ({ page }) => {
        const { id } = await setup(page);
        await page.evaluate(() => fetch('/api/me/settings', { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ language: 'fr' }) }));
        await page.goto(`/focus/${id}`);
        await page.getByRole('button', { name: 'Je bloque' }).click();
        const dialog = page.getByRole('dialog', { name: 'Je bloque' });
        await expect(dialog.locator('.stuck-sheet__option .option-card__title')).toHaveText(['C’est trop gros', 'Je ne sais pas par où commencer', 'C’est ennuyeux', 'Ça m’angoisse ou ça me gêne', 'Pas aujourd’hui']);
    });
});
