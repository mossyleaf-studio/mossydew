import { expect, test } from './support/test.js';
import { row, signIn, unique } from './support/session.js';
import { freshAccount, parisDay, seedTask, switchAdhdOn } from './support/adhd.js';

test.beforeEach(async ({ page }) => {
    await signIn(page);
});

test('a project task added to today stays in its project', async ({ page }) => {
    const project = unique('Garden');
    const task = unique('Plant tulips');

    await page.locator('.shell__rail').getByRole('button', { name: 'New project' }).click();
    await page.getByRole('dialog').getByLabel('Name').fill(project);
    await page.getByRole('button', { name: 'Create project' }).click();
    await expect(page.getByRole('heading', { level: 1, name: project })).toBeVisible();

    await page.getByLabel('New task').fill(task);
    await page.getByLabel('New task').press('Enter');
    await row(page, task).getByRole('button', { name: 'Add to today' }).click();
    await expect(row(page, task).getByRole('button', { name: 'Remove from today' })).toBeVisible();

    await page.locator('.shell__rail').getByRole('link', { name: 'Today' }).click();
    await expect(row(page, task)).toBeVisible();
    await expect(row(page, task)).toContainText(project);

    await page.locator('.shell__rail').getByRole('link', { name: project }).click();
    await expect(row(page, task)).toBeVisible();
});

test('adding a task after switching projects keeps the current project list', async ({ page }) => {
    const first = unique('Art');
    const second = unique('Home');
    const firstTask = unique('Sketch');
    const secondTask = unique('Vacuum');

    for (const [project, task] of [[first, firstTask], [second, secondTask]]) {
        await page.locator('.shell__rail').getByRole('button', { name: 'New project' }).click();
        await page.getByRole('dialog').getByLabel('Name').fill(project);
        await page.getByRole('button', { name: 'Create project' }).click();
        await expect(page.getByRole('heading', { level: 1, name: project })).toBeVisible();
        await page.getByLabel('New task').fill(task);
        await page.getByLabel('New task').press('Enter');
        await expect(row(page, task)).toBeVisible();
    }

    await page.reload();
    await expect(row(page, secondTask)).toBeVisible();
    await page.locator('.shell__rail').getByRole('link', { name: first }).click();
    await expect(row(page, firstTask)).toBeVisible();
    await page.locator('.shell__rail').getByRole('link', { name: second }).click();
    await expect(row(page, secondTask)).toBeVisible();

    const added = unique('Dust');
    await page.getByLabel('New task').fill(added);
    await page.getByLabel('New task').press('Enter');
    await expect(row(page, added)).toBeVisible();
    await expect(row(page, secondTask)).toBeVisible();
    await expect(row(page, firstTask)).toHaveCount(0);
});

test('planning a task for tomorrow moves it from today to upcoming', async ({ page }) => {
    const task = unique('Call grandma');
    await page.getByLabel('New task').fill(task);
    await page.getByLabel('New task').press('Enter');
    await expect(row(page, task)).toBeVisible();

    await row(page, task).getByRole('button', { name: 'Plan' }).click();
    await page.getByRole('button', { name: 'Tomorrow' }).click();
    await expect(row(page, task)).toHaveCount(0);

    await page.locator('.shell__rail').getByRole('link', { name: 'Tasks', exact: true }).click();
    await page.getByRole('navigation', { name: 'Task views' }).getByRole('link', { name: 'Upcoming', exact: true }).click();
    await expect(page.locator('.upcoming__day', { hasText: 'Tomorrow' }).locator('.task-row', { hasText: task })).toBeVisible();
});

test('a task with a deadline and no planned day waits on its deadline in upcoming until it is planned', async ({ page }) => {
    const task = unique('Send the invoice');
    await page.goto('/inbox');
    await page.getByLabel('New task').fill(task);
    await page.getByLabel('New task').press('Enter');
    await row(page, task).getByRole('button', { name: task, exact: true }).click();
    const editor = page.getByRole('dialog');
    const deadline = new Date(Date.now() + 2 * 86400000);
    await editor.getByRole('spinbutton').first().click();
    await page.keyboard.type(`${String(deadline.getDate()).padStart(2, '0')}${String(deadline.getMonth() + 1).padStart(2, '0')}${deadline.getFullYear()}`);
    await editor.getByRole('button', { name: 'Save changes' }).click();
    await expect(editor).toBeHidden();

    await page.locator('.shell__rail').getByRole('link', { name: 'Tasks', exact: true }).click();
    await page.getByRole('navigation', { name: 'Task views' }).getByRole('link', { name: 'Upcoming', exact: true }).click();
    const shown = page.locator('.upcoming .task-row', { hasText: task });
    const day = page.locator('.upcoming__day', { has: page.locator('.task-row', { hasText: task }) });
    await expect(shown).toHaveCount(1);
    await expect(shown).toContainText(`Due ${await day.locator('.upcoming__weekday').textContent()}`);

    await shown.getByRole('button', { name: 'Plan' }).click();
    await page.getByRole('button', { name: 'Tomorrow' }).click();
    await expect(page.locator('.upcoming__day', { has: page.locator('.upcoming__weekday', { hasText: 'Tomorrow' }) }).locator('.task-row', { hasText: task })).toBeVisible();
    await expect(shown).toHaveCount(1);
});

test('a date picked on the calendar plans the task', async ({ page }) => {
    const task = unique('Dentist');
    await page.getByLabel('New task').fill(task);
    await page.getByLabel('New task').press('Enter');

    await row(page, task).getByRole('button', { name: 'Plan' }).click();
    await page.getByRole('button', { name: 'Pick a date' }).click();
    await page.getByRole('button', { name: 'Next month' }).click();
    await page.locator('.plan-menu__calendar .calendar__day:not([data-outside-view])', { hasText: /^15$/ }).click();
    await expect(row(page, task)).toHaveCount(0);
});

test('the plan menu of a mid-height row stays on screen with its calendar open', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await freshAccount(page);
    const titles = Array.from({ length: 10 }, (_, index) => `Errand ${index}`);
    for (const title of titles) {
        expect((await page.request.post('/api/tasks', { data: { title } })).ok()).toBeTruthy();
    }
    await page.goto('/inbox');
    await expect(row(page, titles[9])).toBeVisible();
    const distances = await page.locator('.shell__main .task-row').evaluateAll((rows) => rows.map((element) => {
        const box = element.getBoundingClientRect();
        return Math.abs(box.y + box.height / 2 - window.innerHeight / 2);
    }));
    const middle = page.locator('.shell__main .task-row').nth(distances.indexOf(Math.min(...distances)));

    await middle.getByRole('button', { name: 'Plan' }).click();
    await page.getByRole('button', { name: 'Pick a date' }).click();
    const menu = page.locator('.plan-menu');
    await expect(menu.locator('.calendar__day').first()).toBeVisible();
    await expect(menu).toBeInViewport({ ratio: 1 });

    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await page.setViewportSize({ width: 844, height: 390 });
    await middle.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    await middle.getByRole('button', { name: 'Plan' }).click();
    await page.getByRole('button', { name: 'Pick a date' }).click();
    await expect(menu).toBeInViewport({ ratio: 1 });
    for (const target of [
        menu.getByRole('button', { name: /^Today/ }),
        menu.getByRole('button', { name: 'Next month' }),
        menu.locator('.calendar__day').last(),
        menu.getByRole('button', { name: 'Not planned' }),
    ]) {
        await target.scrollIntoViewIfNeeded();
        await expect(target).toBeInViewport({ ratio: 1 });
    }

    for (const key of ['Tab', 'Shift+Tab']) {
        for (let press = 0; press < 10; press++) {
            await page.keyboard.press(key);
            await expect(menu.locator(':focus')).toBeInViewport({ ratio: 1 });
        }
    }
});

test('the deadline calendar of the task editor stays on screen in a short window', async ({ page }) => {
    await freshAccount(page);
    await switchAdhdOn(page);
    const task = unique('Deadline');
    await seedTask(page, task);
    await page.goto('/inbox');
    await row(page, task).getByRole('button', { name: `More actions for “${task}”` }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByRole('dialog', { name: 'Edit task' }).getByRole('button', { name: 'Open the calendar' }).click();

    const calendar = page.locator('.date-field__content');
    await expect(calendar).toBeInViewport({ ratio: 1 });
    await calendar.locator('.calendar__day').last().scrollIntoViewIfNeeded();
    await expect(calendar.locator('.calendar__day').last()).toBeInViewport({ ratio: 1 });
});

test('the plan menu opens folded however it was closed', async ({ page }) => {
    const task = unique('Folded');
    await page.goto('/inbox');
    await page.getByLabel('New task').fill(task);
    await page.getByLabel('New task').press('Enter');
    const button = row(page, task).getByRole('button', { name: 'Plan' });
    const menu = page.locator('.plan-menu');
    const calendar = page.locator('.plan-menu__calendar');
    const unfold = async () => {
        await expect(menu).toBeVisible();
        await expect(calendar).toHaveCount(0);
        await menu.getByRole('button', { name: 'Pick a date' }).click();
        await expect(calendar).toBeVisible();
    };

    await button.click();
    await unfold();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();

    await row(page, task).focus();
    await page.keyboard.press('d');
    await unfold();
    await page.getByRole('heading', { level: 1 }).click();
    await expect(menu).toBeHidden();

    for (const choice of [/^Tomorrow/, /^Next week/, 'Not planned']) {
        await button.click();
        await unfold();
        await menu.getByRole('button', { name: choice }).click();
        await expect(menu).toBeHidden();
    }

    await button.click();
    await unfold();
    await menu.getByRole('button', { name: /^Today/ }).click();
    await expect(menu).toBeHidden();
    await row(page, task).focus();
    await page.keyboard.press('d');
    await unfold();
    await menu.getByRole('button', { name: 'Next month' }).click();
    await calendar.locator('.calendar__day:not([data-outside-view])', { hasText: /^15$/ }).click();
    await expect(menu).toBeHidden();
});

test('the plan menu opens folded after a day was chosen on its calendar', async ({ page }) => {
    const task = unique('Again');
    await page.goto('/inbox');
    await page.getByLabel('New task').fill(task);
    await page.getByLabel('New task').press('Enter');
    await row(page, task).getByRole('button', { name: 'Plan' }).click();
    await page.getByRole('button', { name: 'Pick a date' }).click();
    await page.locator('.plan-menu__calendar .calendar__day[data-today]').click();
    await row(page, task).getByRole('button', { name: 'Plan' }).click();
    await expect(page.locator('.plan-menu')).toBeVisible();
    await expect(page.locator('.plan-menu__calendar')).toHaveCount(0);
});

test('keyboard shortcut t brings a task back to today', async ({ page }) => {
    const task = unique('Shortcut');
    await page.goto('/inbox');
    await page.getByLabel('New task').fill(task);
    await page.getByLabel('New task').press('Enter');
    await row(page, task).focus();
    await page.keyboard.press('t');
    await expect(row(page, task).getByRole('button', { name: 'Remove from today' })).toBeVisible();
});

const KEYS = ['click', 'Enter', 'Space'];

const press = (locator, key) => (key === 'click' ? locator.click() : locator.press(key));

function writes(page) {
    const sent = [];
    page.on('request', (request) => request.method() !== 'GET' && sent.push(request.url()));
    return sent;
}

test('choosing the planned day again closes the plan menu and sends nothing', async ({ page }) => {
    await freshAccount(page);
    const task = unique('Same day');
    await seedTask(page, task, { plan: 'today' });
    await page.goto('/inbox');
    const button = row(page, task).getByRole('button', { name: 'Plan' });
    const sent = writes(page);

    for (const key of KEYS) {
        await button.click();
        await page.getByRole('button', { name: 'Pick a date' }).click();
        await press(page.locator('.plan-menu__calendar .calendar__day[data-selected]'), key);
        await expect(page.locator('.plan-menu')).toBeHidden();
        await expect(button).toBeFocused();
    }
    await expect(row(page, task).getByRole('button', { name: 'Remove from today' })).toBeVisible();
    expect(sent).toEqual([]);
});

async function editTask(page, task) {
    await row(page, task).getByRole('button', { name: task, exact: true }).click();
    return page.getByRole('dialog', { name: 'Edit task' });
}

async function chooseDay(page, editor, day, key) {
    const trigger = editor.getByRole('button', { name: 'Open the calendar' });
    await trigger.click();
    const calendar = page.locator('.date-field__content');
    await press(calendar.locator(day), key);
    await expect(calendar).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(editor).toBeVisible();
}

const dueOn = async (page, id) => (await (await page.request.get(`/api/tasks/${id}`)).json()).dueOn;

test('choosing the deadline again closes the calendar and keeps the date', async ({ page }) => {
    await freshAccount(page);
    const task = unique('Same deadline');
    const id = await seedTask(page, task, { dueOn: parisDay(3) });
    await page.goto('/inbox');
    const editor = await editTask(page, task);
    const segments = editor.getByRole('spinbutton');
    const before = await segments.allTextContents();

    for (const key of KEYS) {
        await chooseDay(page, editor, '.calendar__day[data-selected]', key);
        expect(await segments.allTextContents()).toEqual(before);
    }
    await editor.getByRole('button', { name: 'Save changes' }).click();
    await expect(editor).toBeHidden();
    expect(await dueOn(page, id)).toBe(parisDay(3));
});

test('a first and another deadline close the calendar, and the date can still be cleared', async ({ page }) => {
    await freshAccount(page);
    const task = unique('New deadline');
    const id = await seedTask(page, task);
    await page.goto('/inbox');
    const editor = await editTask(page, task);
    const day = (number) => `.calendar__day:not([data-outside-view]):text-is("${number}")`;

    await chooseDay(page, editor, day(10), 'click');
    await chooseDay(page, editor, day(10), 'Enter');
    await chooseDay(page, editor, day(20), 'Space');
    await expect(editor.getByRole('spinbutton').first()).toHaveText('20');
    await editor.getByRole('button', { name: 'Clear the date' }).click();
    await expect(editor.getByRole('button', { name: 'Clear the date' })).toHaveCount(0);
    await expect(editor.getByRole('spinbutton').first()).toBeFocused();
    await expect(page.locator('.date-field__content')).toBeHidden();
    await chooseDay(page, editor, day(15), 'click');
    await editor.getByRole('button', { name: 'Save changes' }).click();
    await expect(editor).toBeHidden();
    expect(await dueOn(page, id)).toMatch(/-15$/);
});
