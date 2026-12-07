import { expect, test } from '@playwright/test';
import { row, unique } from './support/session.js';
import { addStep, dismissCelebration, freshAccount, MIN_TOUCH_REM, newProject, newTask, openFocus, switchAdhdOn, touchHeight } from './support/adhd.js';

const bar = (page) => page.locator('.focus-timer__bar');

test.describe('Focus screen', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    test('ADHD mode off: no Focus in the menu, /focus goes to Today and /focus/abc is not found', async ({ page }) => {
        await freshAccount(page);
        const drawing = unique('Fox drawing');
        const project = unique('Drawings');
        await newProject(page, project);
        const id = await newTask(page, drawing);

        await row(page, drawing).getByRole('button', { name: `More actions for “${drawing}”` }).click();
        await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
        await expect(page.getByRole('menuitem', { name: 'Focus' })).toHaveCount(0);
        await page.keyboard.press('Escape');

        await page.goto(`/focus/${id}`);
        await expect(page).toHaveURL('/');
        await page.goto('/focus/abc');
        await expect(page.getByText('Page not found')).toBeVisible();
    });

    test('Focus shows the next step, runs a 5-minute timer and completes the task', async ({ page }) => {
        await page.clock.install();
        await freshAccount(page);
        await switchAdhdOn(page);
        const project = unique('Drawings');
        const drawing = unique('Fox drawing');
        const sketch = unique('Sketch');
        const colouring = unique('Colouring');
        await newProject(page, project);
        const id = await newTask(page, drawing);
        await addStep(page, drawing, sketch);
        await addStep(page, drawing, colouring);

        const trigger = row(page, drawing).getByRole('button', { name: `More actions for “${drawing}”` });
        expect(await touchHeight(page, trigger)).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
        await trigger.click();
        await expect(page.getByRole('menuitem').first()).toHaveText('Focus');
        expect(await touchHeight(page, page.getByRole('menuitem').first())).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
        await page.getByRole('menuitem', { name: 'Focus' }).click();
        await expect(page).toHaveURL(`/focus/${id}`);

        await expect(page.getByRole('heading', { level: 1, name: drawing })).toBeVisible();
        await expect(page.locator('.focus__context')).toContainText(project);
        await expect(page.getByText('Next step', { exact: true })).toBeVisible();
        await expect(page.locator('.focus__step-title')).toHaveText(sketch);
        await expect(page.getByText('0 / 2 steps done')).toBeVisible();
        for (const control of await page.locator('.focus button').all()) {
            expect(await touchHeight(page, control)).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
        }

        const writes = [];
        page.on('request', (request) => request.url().includes('/api/') && request.method() !== 'GET' && writes.push(request.url()));
        await expect(page.getByRole('button', { name: '5 min', pressed: true })).toBeVisible();
        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        await expect(bar(page)).toHaveAttribute('aria-valuetext', /5 min left, until \d{1,2}:\d{2}/);
        await expect(page.locator('.focus-timer__cheer')).toHaveText('You started. Just these 5 minutes.');
        const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('mossydew.focus')));
        expect(stored).toMatchObject({ taskId: id, minutes: 5 });

        await page.reload();
        await expect(bar(page)).toBeVisible();
        expect((await page.evaluate(() => JSON.parse(localStorage.getItem('mossydew.focus')))).endsAt).toBe(stored.endsAt);

        await page.clock.fastForward('05:01');
        await expect(page.locator('.focus-timer__over').getByText("Time's up.")).toBeVisible();
        await expect(page.getByRole('button', { name: 'Keep going' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Stop here' })).toBeVisible();
        expect(writes).toEqual([]);
        await page.getByRole('button', { name: 'Keep going' }).click();
        await expect(bar(page)).toHaveAttribute('aria-valuetext', /5 min left/);

        const stepDone = page.waitForResponse((response) => response.url().endsWith('/complete') && response.ok());
        await page.getByRole('checkbox', { name: `Complete “${sketch}”` }).click();
        await stepDone;
        await dismissCelebration(page);
        await expect(page.locator('.focus__step-title')).toHaveText(colouring);
        await expect(page.getByText('1 / 2 steps done')).toBeVisible();
        await expect(page).toHaveURL(`/focus/${id}`);
        await expect(bar(page)).toBeVisible();

        await page.getByRole('button', { name: 'Step done' }).click();
        const lastDone = page.waitForResponse((response) => response.url().endsWith('/complete') && response.ok());
        await page.getByRole('button', { name: "Yes, it's done" }).click();
        await lastDone;
        await expect(page.getByText(`“${drawing}” is done`)).toBeVisible();
        await expect(page.getByRole('button', { name: 'Back to Today' })).toBeVisible();
        expect(await page.evaluate(() => localStorage.getItem('mossydew.focus'))).toBeNull();
    });

    test('F1: a failed Done keeps the task and its timer', async ({ page }) => {
        await page.clock.install();
        await freshAccount(page);
        await switchAdhdOn(page);
        const title = unique('Fox drawing');
        await newProject(page, unique('Drawings'));
        const id = await newTask(page, title);
        await openFocus(page, title);
        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        await expect(bar(page)).toBeVisible();

        await page.route('**/api/tasks/*/complete', (route) => route.fulfill({ status: 500 }));
        await page.getByRole('button', { name: 'Done', exact: true }).click();

        await expect(page.getByTestId('toast').first()).toBeVisible();
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
        await expect(page.getByText('is done')).toHaveCount(0);
        expect(await page.evaluate(() => JSON.parse(localStorage.getItem('mossydew.focus')))).toMatchObject({ taskId: id });
        await expect(bar(page)).toBeVisible();
    });

    test('B10: the timer status announces start, end and stop', async ({ page }) => {
        await page.clock.install();
        await freshAccount(page);
        await switchAdhdOn(page);
        const title = unique('Fox drawing');
        await newProject(page, unique('Drawings'));
        await newTask(page, title);
        await openFocus(page, title);

        const status = page.locator('.focus-timer [role="status"]');
        await expect(status).toHaveCount(1);
        await expect(status).toHaveText('');
        await page.getByRole('button', { name: "I'm stuck" }).click();
        await page.getByRole('button', { name: /It's boring/ }).click();
        await expect(status).toHaveText('Just 5 minutes, then you can stop.');
        await page.clock.fastForward('05:01');
        await expect(status).toHaveText("Time's up.");
        await page.getByRole('button', { name: 'Stop here' }).click();
        await expect(status).toHaveText('');
        await expect(status).toHaveCount(1);
    });

    test('B14: an ended timer is cleared by Step done', async ({ page }) => {
        await page.clock.install();
        await freshAccount(page);
        await switchAdhdOn(page);
        const drawing = unique('Fox drawing');
        await newProject(page, unique('Drawings'));
        await newTask(page, drawing);
        await addStep(page, drawing, unique('Sketch'));
        await addStep(page, drawing, unique('Colouring'));
        await openFocus(page, drawing);
        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        await page.clock.fastForward('05:01');
        await expect(page.locator('.focus-timer__over')).toBeVisible();

        const done = page.waitForResponse((response) => response.url().endsWith('/complete') && response.ok());
        await page.getByRole('button', { name: 'Step done' }).click();
        await done;
        await dismissCelebration(page);

        await expect(page.locator('.focus-timer__over')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Start 5 minutes' })).toBeVisible();
        expect(await page.evaluate(() => localStorage.getItem('mossydew.focus'))).toBeNull();
    });

    test('Not now plans it for tomorrow and Leave changes nothing', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const project = unique('Chores');
        const first = unique('Water the plants');
        const second = unique('Call the bank');
        await newProject(page, project);
        await newTask(page, first);
        const secondId = await newTask(page, second);

        await openFocus(page, first);
        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        await expect(bar(page)).toBeVisible();
        await page.getByRole('button', { name: 'Not now' }).click();
        await page.getByRole('menuitem', { name: 'Tomorrow' }).click();
        await expect(page.getByText('Planned for tomorrow.').first()).toBeVisible();
        await expect(page.getByRole('heading', { level: 1, name: project })).toBeVisible();
        expect(await page.evaluate(() => localStorage.getItem('mossydew.focus'))).toBeNull();

        await page.goto(`/focus/${secondId}`);
        await page.getByRole('button', { name: 'Leave' }).click();
        await expect(page).toHaveURL('/');
    });

    test('a subtask shows its parent instead of steps and Done completes it', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const drawing = unique('Fox drawing');
        const sketch = unique('Sketch');
        await newProject(page, unique('Drawings'));
        await newTask(page, drawing);
        await addStep(page, drawing, sketch);

        const step = page.locator('.task-list__subtasks .task-row', { hasText: sketch });
        await step.getByRole('button', { name: `More actions for “${sketch}”` }).click();
        await page.getByRole('menuitem', { name: 'Focus' }).click();

        await expect(page.getByRole('heading', { level: 1, name: sketch })).toBeVisible();
        await expect(page.locator('.focus__context')).toHaveText(`Step of “${drawing}”`);
        await expect(page.getByText('Next step', { exact: true })).toHaveCount(0);
        const completed = page.waitForResponse((response) => response.url().endsWith('/complete') && response.ok());
        await page.getByRole('button', { name: 'Done', exact: true }).click();
        await completed;
        await expect(page.getByText(`“${sketch}” is done`)).toBeVisible();
    });

    test('an unknown task shows the missing state, and reduced motion stops the bar easing', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await freshAccount(page);
        await switchAdhdOn(page);

        await page.goto('/focus/01K00000000000000000000000');
        await expect(page.getByText("This task isn't here any more")).toBeVisible();
        await expect(page.getByRole('button', { name: 'Back to Today' })).toBeVisible();

        const project = unique('Quiet');
        const title = unique('Read a page');
        await page.goto('/');
        await newProject(page, project);
        await newTask(page, title);
        await openFocus(page, title);
        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        const duration = await page.locator('.focus-timer__fill').evaluate((element) => getComputedStyle(element).transitionDuration);
        expect(parseFloat(duration)).toBeLessThan(0.001);
    });
});

test('Focus on desktop opens from the menu and shows the task', async ({ page }) => {
    await freshAccount(page);
    await switchAdhdOn(page);
    const project = unique('Desk');
    const title = unique('Write the letter');
    await newProject(page, project);
    await newTask(page, title);

    await openFocus(page, title);

    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start 5 minutes' })).toBeVisible();
});
