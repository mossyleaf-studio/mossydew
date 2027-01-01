import { expect, test } from './support/test.js';
import { row, unique } from './support/session.js';
import { addStep, buttonsAfterH1, dismissCelebration, freshAccount, MIN_TOUCH_REM, newProject, newTask, openFocus, parisDay, seedCardFirst, seedStep, seedTask, switchAdhdOn, touchHeight } from './support/adhd.js';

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
        await expect(page.locator('.shell__rail')).toBeVisible();
        await page.goto('/focus/abc');
        await expect(page.getByText('Page not found')).toBeVisible();
    });

    for (const [label, size] of [['portrait', { width: 820, height: 1180 }], ['landscape', { width: 1180, height: 820 }]]) {
        test(`iPad ${label}: Focus has no rail and a centred column, Leave brings the rail back`, async ({ page }) => {
            await page.setViewportSize(size);
            await freshAccount(page);
            await switchAdhdOn(page);
            const id = await seedTask(page, unique('Fox drawing'), { plan: 'today' });
            await page.goto('/');
            await page.goto(`/focus/${id}`);
            await expect(page.locator('.focus__title')).toBeVisible();
            await expect(page.locator('.shell__rail')).toBeHidden();
            await expect(page.locator('.section-tabs')).toHaveCount(0);

            const box = await page.locator('.focus.page').boundingBox();
            expect(Math.abs(box.x - (size.width - box.x - box.width))).toBeLessThan(16);

            await page.locator('.focus__actions').getByRole('button', { name: 'Leave' }).click();
            await expect(page).toHaveURL('/');
            await expect(page.locator('.shell__rail')).toBeVisible();
        });
    }

    test('phone width: Focus has no tab bar or strip and its bottom bar is reachable', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await freshAccount(page);
        await switchAdhdOn(page);
        const id = await seedTask(page, unique('Fox drawing'), { plan: 'today' });
        await page.goto('/');
        await page.goto(`/focus/${id}`);
        await expect(page.locator('.focus__title')).toBeVisible();
        await expect(page.locator('.shell__tabs')).toBeHidden();
        await expect(page.locator('.shell__strip')).toBeHidden();
        await expect(page.locator('.section-tabs')).toHaveCount(0);

        const bar = page.locator('.focus__actions');
        await bar.scrollIntoViewIfNeeded();
        await expect(bar.getByRole('button', { name: 'Leave' })).toBeInViewport();
        await expect(bar.getByRole('button', { name: 'Done', exact: true })).toBeInViewport();

        await bar.getByRole('button', { name: 'Leave' }).click();
        await expect(page).toHaveURL('/');
        await expect(page.locator('.shell__tabs')).toBeVisible();
        await expect(page.locator('.shell__strip')).toBeVisible();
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
        await expect(page.locator('.empty-state__title', { hasText: `“${drawing}” is done` })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Back to Today' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Start', exact: true })).toHaveCount(0);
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
        await page.locator('.focus__actions').getByRole('button', { name: 'Step done' }).click();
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

    test('a focused step shows its parent, reads Step done and asks about the parent on its last step', async ({ page }) => {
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
        await expect(page.getByRole('button', { name: 'Done', exact: true })).toHaveCount(0);
        await page.getByRole('button', { name: 'Step done' }).click();
        await expect(page.getByText(`That was the last step. Is “${drawing}” done?`)).toBeVisible();
        await expect(page.getByRole('button', { name: "Yes, it's done" })).toBeFocused();
        const completed = page.waitForResponse((response) => response.url().endsWith('/complete') && response.ok());
        await page.getByRole('button', { name: "Yes, it's done" }).click();
        await completed;
        await dismissCelebration(page);
        await expect(page.locator('.empty-state__title', { hasText: `“${sketch}” is done` })).toBeVisible();
    });

    const completed = (page) => page.waitForResponse((response) => response.url().endsWith('/complete') && response.ok());
    const subtaskSaved = (page) => page.waitForResponse((response) => response.url().endsWith('/subtasks') && response.request().method() === 'POST' && response.ok());
    const isDone = async (page, id) => (await (await page.request.get(`/api/tasks/${id}`)).json()).done;
    const order = (page, first, second) => page.evaluate(([a, b]) => {
        const find = (key) => (key.startsWith('.') ? document.querySelector(key) : [...document.querySelectorAll('.focus button')].find((button) => button.textContent.trim() === key));
        return Boolean(find(a).compareDocumentPosition(find(b)) & Node.DOCUMENT_POSITION_FOLLOWING);
    }, [first, second]);

    test('Start comes first, full width and touch-sized', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const id = await seedTask(page, unique('Fox drawing'), { plan: 'today', notes: 'Paper' });
        await page.goto(`/focus/${id}`);

        const names = await buttonsAfterH1(page);
        expect(names[0]).toBe('Start 5 minutes');
        expect(names.indexOf('Notes')).toBeGreaterThan(0);
        expect(names.indexOf("I'm stuck")).toBeGreaterThan(names.indexOf('Notes'));
        expect(names.indexOf('Half a day')).toBeGreaterThan(names.indexOf("I'm stuck"));

        const start = page.getByRole('button', { name: 'Start 5 minutes' });
        expect(await touchHeight(page, start)).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
        const column = await page.locator('.focus').evaluate((element) => {
            const style = getComputedStyle(element);
            return element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        });
        expect(Math.abs((await start.boundingBox()).width - column)).toBeLessThanOrEqual(1);
        await start.click();
        await expect(bar(page)).toHaveAttribute('aria-valuetext', /5 min left/);
    });

    test("with a Next step card: h1, card, Start, I'm stuck", async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const parent = await seedTask(page, unique('Fox drawing'), { plan: 'today' });
        await seedStep(page, parent, unique('Sketch'));
        await seedStep(page, parent, unique('Colouring'));
        await page.goto(`/focus/${parent}`);

        expect((await buttonsAfterH1(page))[0]).toBe('Start 5 minutes');
        expect(await order(page, '.focus__step', 'Start 5 minutes')).toBe(true);
        expect(await order(page, 'Start 5 minutes', "I'm stuck")).toBe(true);
        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        await expect(bar(page)).toBeVisible();
        expect((await page.evaluate(() => JSON.parse(localStorage.getItem('mossydew.focus')))).taskId).toBe(parent);
    });

    test('timer lengths are a segmented control, the estimate keeps chips', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const id = await seedTask(page, unique('Fox drawing'), { plan: 'today' });
        expect((await page.request.post(`/api/tasks/${id}/estimate`, { data: { minutes: 60 } })).ok()).toBeTruthy();
        await page.goto(`/focus/${id}`);

        const lengths = page.getByRole('group', { name: 'How long', exact: true });
        await expect(page.locator('.focus-timer__length').first()).not.toHaveClass(/chip/);
        await expect(lengths.getByRole('button', { name: '1 h' })).toBeVisible();
        await page.getByRole('button', { name: 'Change the duration' }).click();
        await expect(page.getByRole('group', { name: 'How long will it take?' }).getByRole('button').first()).toHaveClass(/chip/);
        await lengths.getByRole('button', { name: '15 min' }).click();
        await expect(page.getByRole('button', { name: 'Start 15 minutes' })).toBeVisible();
    });

    test('Step done on step 1 leads to step 2', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const parent = await seedTask(page, unique('Fox drawing'), { plan: 'today' });
        const first = unique('Sketch');
        const second = unique('Colouring');
        const firstId = await seedStep(page, parent, first);
        const secondId = await seedStep(page, parent, second);
        await page.goto('/');
        await page.goto(`/focus/${firstId}`);

        const done = completed(page);
        await page.getByRole('button', { name: 'Step done' }).click();
        await done;
        await dismissCelebration(page);
        await expect(page.locator('.empty-state__title', { hasText: `“${first}” is done` })).toBeVisible();
        const after = page.locator('.focus__after');
        await expect(after).toContainText('Next step');
        await expect(after).toContainText(second);
        await expect(page.getByRole('button', { name: 'Back to Today' })).toBeVisible();
        await page.getByRole('button', { name: 'Start', exact: true }).click();
        await expect(page).toHaveURL(`/focus/${secondId}`);
        await expect(page.getByRole('heading', { level: 1, name: second })).toBeVisible();
        await page.goBack();
        await expect(page).not.toHaveURL(`/focus/${firstId}`);
    });

    test('the next step is offered even when the Today lookup fails', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const parent = await seedTask(page, unique('Fox drawing'), { plan: 'today' });
        const second = unique('Colouring');
        const firstId = await seedStep(page, parent, unique('Sketch'));
        await seedStep(page, parent, second);
        await page.goto('/');
        await page.goto(`/focus/${firstId}`);
        await page.route('**/api/tasks/today', (route) => route.abort());

        const done = completed(page);
        await page.getByRole('button', { name: 'Step done' }).click();
        await done;
        await dismissCelebration(page);
        await expect(page.locator('.focus__after')).toContainText(second);
    });

    test('a focused last step asks about the parent; Yes completes both', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const title = unique('Fox drawing');
        const step = unique('Sketch');
        const parent = await seedTask(page, title, { plan: 'today' });
        const stepId = await seedStep(page, parent, step);
        await page.goto(`/focus/${stepId}`);

        const writes = [];
        page.on('request', (request) => request.url().includes('/api/') && request.method() !== 'GET' && writes.push(request.url()));
        await page.getByRole('button', { name: 'Step done' }).click();
        await expect(page.getByText(`That was the last step. Is “${title}” done?`)).toBeVisible();
        await expect(page.getByRole('button', { name: "Yes, it's done" })).toBeFocused();
        expect(writes).toEqual([]);

        const done = completed(page);
        await page.getByRole('button', { name: "Yes, it's done" }).click();
        await done;
        await dismissCelebration(page);
        await expect.poll(() => isDone(page, parent)).toBe(true);
        await expect(page.locator('.empty-state__title', { hasText: `“${step}” is done` })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Back to Today' })).toBeVisible();
    });

    test('the parent question stays on screen while the last step of a top-level task is being completed', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const title = unique('Fox drawing');
        const step = unique('Sketch');
        const parent = await seedTask(page, title, { plan: 'today' });
        await seedStep(page, parent, step);
        await page.goto(`/focus/${parent}`);

        let release;
        const gate = new Promise((resolve) => { release = resolve; });
        await page.route('**/api/tasks/*/complete', async (route) => {
            await gate;
            await route.continue();
        });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));

        await page.getByRole('checkbox', { name: `Complete “${step}”` }).click();
        const question = page.getByText(`That was the last step. Is “${title}” done?`);
        await expect(question).toBeVisible();
        const done = completed(page);
        await page.getByRole('button', { name: "Yes, it's done" }).click();
        await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
        await expect(question).toBeVisible();
        expect(errors).toEqual([]);

        release();
        await done;
        await dismissCelebration(page);
        await expect(page.getByRole('button', { name: 'Back to Today' })).toBeVisible();
    });

    test('Not yet on a focused last step adds the next one and offers it', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const parent = await seedTask(page, unique('Fox drawing'), { plan: 'today' });
        const stepId = await seedStep(page, parent, unique('Sketch'));
        await page.goto(`/focus/${stepId}`);

        const writes = [];
        page.on('request', (request) => request.url().endsWith('/complete') && writes.push(request.url()));
        await page.getByRole('button', { name: 'Step done' }).click();
        await page.getByRole('button', { name: 'Not yet' }).click();
        const dialog = page.getByRole('dialog', { name: 'Make it smaller' });
        await expect(dialog.getByText("What's the next step?")).toBeVisible();
        await dialog.getByRole('button', { name: 'Close' }).click();
        await expect(dialog).toBeHidden();
        expect(writes).toEqual([]);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

        await page.getByRole('button', { name: 'Step done' }).click();
        await page.getByRole('button', { name: 'Not yet' }).click();
        const saved = subtaskSaved(page);
        const done = completed(page);
        await dialog.getByRole('button', { name: 'Write one rough sentence' }).click();
        await saved;
        await done;
        await dismissCelebration(page);
        await dialog.getByRole('button', { name: 'Done' }).click();
        const after = page.locator('.focus__after');
        await expect(after).toContainText('Next step');
        await expect(after).toContainText('Write one rough sentence');
        await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
    });

    test('the last step then a planned task: Next up with its reason', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const parent = await seedTask(page, unique('Fox drawing'), { plan: 'today' });
        const stepId = await seedStep(page, parent, unique('Sketch'));
        const otherTitle = unique('Taxes');
        const other = await seedTask(page, otherTitle, { plan: 'today', quadrant: 'do_first' });
        await page.goto(`/focus/${stepId}`);

        await page.getByRole('button', { name: 'Step done' }).click();
        const done = completed(page);
        await page.getByRole('button', { name: "Yes, it's done" }).click();
        await done;
        await dismissCelebration(page);
        const after = page.locator('.focus__after');
        await expect(after).toContainText('Next up');
        await expect(after).toContainText(otherTitle);
        await expect(after).toContainText('Important and urgent');
        await page.getByRole('button', { name: 'Start', exact: true }).click();
        await expect(page).toHaveURL(`/focus/${other}`);
    });

    test('a top-level task without steps falls back to Next up', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const first = await seedTask(page, unique('Water the plants'), { plan: 'today', quadrant: 'do_first' });
        const secondTitle = unique('Call the bank');
        const second = await seedTask(page, secondTitle, { plan: 'today', quadrant: 'schedule' });
        await page.goto(`/focus/${first}`);

        const done = completed(page);
        await page.getByRole('button', { name: 'Done', exact: true }).click();
        await done;
        await dismissCelebration(page);
        await expect(page.locator('.focus__after')).toContainText(secondTitle);
        await page.getByRole('button', { name: 'Start', exact: true }).click();
        await expect(page).toHaveURL(`/focus/${second}`);
    });

    test('reopening a done task runs the same lookup and announces it', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const doneTitle = unique('Water the plants');
        const first = await seedTask(page, doneTitle, { plan: 'today', quadrant: 'do_first' });
        expect((await page.request.post(`/api/tasks/${first}/complete`)).ok()).toBeTruthy();
        await page.goto(`/focus/${first}`);
        await expect(page.locator('.empty-state__title', { hasText: `“${doneTitle}” is done` })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Back to Today', includeHidden: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Start', exact: true, includeHidden: true })).toHaveCount(0);
        await expect(page.locator('p[aria-live="polite"]')).toHaveText(`“${doneTitle}” is done`);

        const secondTitle = unique('Call the bank');
        const second = await seedTask(page, secondTitle, { plan: 'today', quadrant: 'schedule' });
        await page.reload();
        await expect(page.locator('.focus__after')).toContainText('Next up');
        await expect(page.locator('.focus__after')).toContainText(secondTitle);
        await expect(page.locator('p[aria-live="polite"]')).toContainText(`“${doneTitle}” is done`);
        await dismissCelebration(page);
        await page.getByRole('button', { name: 'Start', exact: true }).click();
        await expect(page).toHaveURL(`/focus/${second}`);
    });

    test('Step done wording on a focused step, Done on a plain task', async ({ page }) => {
        await page.clock.install();
        await freshAccount(page);
        await switchAdhdOn(page);
        const parent = await seedTask(page, unique('Fox drawing'), { plan: 'today' });
        const stepId = await seedStep(page, parent, unique('Sketch'));
        await seedStep(page, parent, unique('Colouring'));
        const plain = await seedTask(page, unique('Plain'), { plan: 'today' });
        await page.goto(`/focus/${stepId}`);

        await expect(page.locator('.focus__actions').getByRole('button', { name: 'Step done' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Done', exact: true })).toHaveCount(0);
        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        await page.clock.fastForward('05:01');
        await expect(page.locator('.focus-timer__over').getByRole('button', { name: 'Step done' })).toBeVisible();

        await page.goto(`/focus/${plain}`);
        await expect(page.getByRole('button', { name: 'Done', exact: true })).toBeVisible();
    });

    test('a past deadline on Focus reads like its row', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const title = unique('Late vet');
        const id = await seedTask(page, title, { plan: 'today', dueOn: parisDay(-1) });
        await page.goto('/all');
        const due = row(page, title).locator('.task-row__due');
        await expect(due).toHaveText(/^Was due yesterday, /);
        const words = (await due.textContent()).trim();
        await page.goto(`/focus/${id}`);
        await expect(page.locator('.focus__due')).toHaveText(words);
    });

    test('French: stuck, change and step wording', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const parent = await seedTask(page, unique('Dessin'), { plan: 'today' });
        const stepId = await seedStep(page, parent, unique('Croquis'));
        await seedStep(page, parent, unique('Couleurs'));
        expect((await page.request.post(`/api/tasks/${stepId}/estimate`, { data: { minutes: 60 } })).ok()).toBeTruthy();
        await page.evaluate(() => fetch('/api/me/settings', { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ language: 'fr' }) }));
        await page.goto(`/focus/${stepId}`);

        await expect(page.getByRole('button', { name: 'Étape faite' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Modifier la durée' })).toBeVisible();
        await page.getByRole('button', { name: 'Je bloque' }).click();
        await expect(page.getByRole('dialog', { name: 'Je bloque' }).locator('.option-card__title').first()).toHaveText('Trop gros, ou je ne sais pas par où commencer');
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

test.describe('Focus task menu', () => {
    const more = (page, title) => page.getByRole('button', { name: `More actions for “${title}”` });
    const timerEnd = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('mossydew.focus'))?.endsAt ?? null);
    const watchMissing = (page) => page.evaluate(() => {
        new MutationObserver(() => {
            if (document.body.textContent.includes("This task isn't here any more")) window.sawMissing = true;
        }).observe(document.body, { childList: true, subtree: true });
    });

    async function focusWithTimer(page, data = {}, steps = []) {
        await freshAccount(page);
        await switchAdhdOn(page);
        const title = unique('Fox drawing');
        const id = await seedTask(page, title, { plan: 'today', ...data });
        for (const step of steps) await seedStep(page, id, step);
        await page.goto('/');
        await page.goto(`/focus/${id}`);
        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        await expect(bar(page)).toBeVisible();
        return { id, title, end: await timerEnd(page) };
    }

    async function expectGone(page, id) {
        await expect(page).toHaveURL('/');
        await expect(page.locator('.shell__rail')).toBeVisible();
        expect(await page.evaluate(() => window.sawMissing ?? false)).toBe(false);
        expect(await timerEnd(page)).toBeNull();
        expect((await page.request.get(`/api/tasks/${id}`)).status()).toBe(404);
    }

    test('edits the focused task over Focus and keeps the timer', async ({ page }) => {
        const { id, title, end } = await focusWithTimer(page, { notes: 'Paper' });
        await more(page, title).focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('menuitem', { name: 'Edit' })).toHaveText('Edit');
        for (const name of ['Focus', 'Select', 'Add a subtask']) await expect(page.getByRole('menuitem', { name })).toHaveCount(0);
        await expect(page.getByRole('menuitem', { name: 'Delete task' })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(more(page, title)).toBeFocused();

        await more(page, title).click();
        await page.getByRole('menuitem', { name: 'Edit' }).click();
        const editor = page.getByRole('dialog', { name: 'Edit task' });
        const renamed = unique('Owl drawing');
        await editor.getByRole('textbox', { name: 'Title' }).fill(renamed);
        await editor.getByRole('textbox', { name: 'Notes' }).fill('');
        await editor.getByRole('button', { name: 'Save changes' }).click();

        await expect(editor).toBeHidden();
        await expect(page).toHaveURL(`/focus/${id}`);
        await expect(page.getByRole('heading', { level: 1, name: renamed })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Notes' })).toHaveCount(0);
        await expect(more(page, renamed)).toBeFocused();
        await expect(bar(page)).toBeVisible();
        expect(await timerEnd(page)).toBe(end);
    });

    test('a row keeps Focus, Add a subtask, Select and the edit hint', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const title = unique('Fox drawing');
        await seedTask(page, title, { plan: 'today' });
        await seedCardFirst(page);
        await page.goto('/');
        await row(page, title).getByRole('button', { name: `More actions for “${title}”` }).click();
        for (const name of ['Focus', 'Add a subtask', 'Select']) await expect(page.getByRole('menuitem', { name })).toBeVisible();
        await expect(page.getByRole('menuitem', { name: 'Edit' }).locator('kbd')).toHaveText('e');
    });

    test('Delete task from the menu asks first, then leaves Focus', async ({ page }) => {
        const { id, title, end } = await focusWithTimer(page);
        const confirm = page.getByRole('alertdialog');
        await more(page, title).click();
        await page.getByRole('menuitem', { name: 'Delete task' }).click();
        await confirm.getByRole('button', { name: 'Cancel' }).click();
        await expect(more(page, title)).toBeFocused();
        expect(await timerEnd(page)).toBe(end);

        await watchMissing(page);
        await more(page, title).click();
        await page.getByRole('menuitem', { name: 'Delete task' }).click();
        await confirm.getByRole('button', { name: 'Delete task' }).click();
        await expectGone(page, id);
    });

    test('Delete inside the editor opened from Focus leaves Focus too', async ({ page }) => {
        const { id, title } = await focusWithTimer(page);
        await watchMissing(page);
        await more(page, title).click();
        await page.getByRole('menuitem', { name: 'Edit' }).click();
        await page.getByRole('dialog', { name: 'Edit task' }).getByRole('button', { name: /^Delete/ }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Delete task' }).click();
        await expectGone(page, id);
    });

    test('a deletion answered after Leave does not move the user again', async ({ page }) => {
        const { id, title } = await focusWithTimer(page);
        let release;
        const held = new Promise((resolve) => { release = resolve; });
        await page.route(`**/api/tasks/${id}`, async (route) => {
            if (route.request().method() === 'DELETE') await held;
            await route.continue();
        });
        await more(page, title).click();
        await page.getByRole('menuitem', { name: 'Delete task' }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Delete task' }).click();
        await page.getByRole('button', { name: 'Leave' }).click();
        await expect(page).toHaveURL('/');
        release();
        await expect.poll(() => timerEnd(page)).toBeNull();
        await expect(row(page, title)).toHaveCount(0);
        await expect(page).toHaveURL('/');
    });

    test('deleting a step from the editor opened on Focus stays on the task', async ({ page }) => {
        const first = unique('Sketch ears');
        const second = unique('Ink tail');
        const { id, title, end } = await focusWithTimer(page, {}, [first, second]);
        await more(page, title).click();
        await page.getByRole('menuitem', { name: 'Edit' }).click();
        const editor = page.getByRole('dialog', { name: 'Edit task' });
        await editor.getByRole('button', { name: first, exact: true }).click();
        await expect(editor.getByRole('textbox', { name: 'Title' })).toHaveValue(first);
        await editor.getByRole('button', { name: /^Delete/ }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Delete task' }).click();

        await expect(editor).toBeHidden();
        await expect(page.locator('.focus__step-title')).toHaveText(second);
        await expect(page).toHaveURL(`/focus/${id}`);
        expect(await timerEnd(page)).toBe(end);
    });

    test('the menu cannot be used while the last step question is shown', async ({ page }) => {
        const { title } = await focusWithTimer(page, {}, [unique('Ink tail')]);
        await expect(more(page, title)).toBeEnabled();
        await page.locator('.focus__done').click();
        await expect(page.locator('.focus__last')).toBeVisible();
        await expect(more(page, title)).toBeDisabled();
    });
});
