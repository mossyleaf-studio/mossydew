import { expect, test } from './support/test.js';
import { holdToasts, row, unique, written } from './support/session.js';
import { MIN_TOUCH_REM, freshAccount, parisDay, switchAdhdOn, touchHeight } from './support/adhd.js';

async function todayTask(page, title, data = {}) {
    const created = await page.request.post('/api/tasks', { data: { title, plan: 'today', ...data } });
    expect(created.ok()).toBeTruthy();
}

const button = (page) => page.getByRole('button', { name: 'Wrap up the day' });
const plannedDays = async (page, titles) => (await (await page.request.get('/api/matrix')).json()).filter((task) => titles.includes(task.title)).map((task) => task.plannedOn);

test.describe('Wrap up the day', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    test('moves the open tasks not due today to tomorrow, with undo', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const rent = unique('Pay the rent');
        const chores = [1, 2, 3, 4].map((n) => unique(`Chore ${n}`));
        await todayTask(page, rent, { dueOn: parisDay(0) });
        for (const chore of chores) await todayTask(page, chore);
        await page.goto('/');

        const hint = page.getByText('4 tasks move to tomorrow. Due tasks stay on today.');
        await expect(hint).toBeVisible();
        await expect(button(page)).toHaveAttribute('aria-describedby', (await hint.getAttribute('id')) ?? '');
        expect(await touchHeight(page, button(page))).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);

        await button(page).focus();
        const wrapped = written(page, '/wrap-up');
        await button(page).press('Enter');
        await wrapped;
        const toast = page.getByTestId('toast').filter({ hasText: 'Day wrapped up: 4 tasks moved to tomorrow. 1 due task stays on today.' });
        await expect(toast).toBeVisible();
        await holdToasts(page);
        await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeFocused();
        await expect(button(page)).toHaveCount(0);
        await expect(page.getByRole('region', { name: 'Next up' })).toContainText(rent);
        for (const chore of chores) await expect(row(page, chore)).toHaveCount(0);
        expect(await plannedDays(page, chores)).toEqual(Array(4).fill(parisDay(1)));

        const undone = written(page, '/plan', 4);
        await toast.getByRole('button', { name: 'Undo' }).click();
        await undone;
        await expect(page.getByTestId('toast').filter({ hasText: 'Back as before.' })).toBeVisible();
        await expect.poll(() => plannedDays(page, chores)).toEqual(Array(4).fill(parisDay(0)));
        await expect(page.getByText('4 tasks move to tomorrow. Due tasks stay on today.')).toBeVisible();
    });

    test('is absent with the mode off', async ({ page }) => {
        await freshAccount(page);
        await todayTask(page, unique('Water the ferns'));
        await page.goto('/');
        await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
        await expect(button(page)).toHaveCount(0);

        await switchAdhdOn(page);
        await page.goto('/');
        await expect(button(page)).toBeVisible();
    });

    test('is absent when only due or earlier tasks are left', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        await todayTask(page, unique('Pay the rent'), { dueOn: parisDay(0) });
        await todayTask(page, unique('Old chore'), { plan: 'date', planDate: parisDay(-2) });
        await page.goto('/');
        await expect(page.getByText('Waiting from earlier days')).toBeVisible();
        await expect(button(page)).toHaveCount(0);
    });

    test('is quiet before 17:00 and emphasised from 17:00 in the user’s time zone', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        expect((await page.request.put('/api/me/timezone', { data: { timezone: 'UTC' } })).ok()).toBeTruthy();
        await todayTask(page, unique('Water the ferns'));
        const day = new Date().toISOString().slice(0, 10);
        await page.clock.install({ time: new Date(`${day}T16:59:30Z`) });
        await page.goto('/');

        await expect(button(page)).toHaveClass(/button--ghost/);
        await page.clock.fastForward('01:00');
        await expect(button(page)).toHaveClass(/button--secondary/);
    });

    test('shows a spinner and ignores a second tap while it runs', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const title = unique('Water the ferns');
        await todayTask(page, title);
        let release;
        const gate = new Promise((resolve) => { release = resolve; });
        await page.route('**/api/tasks/today/wrap-up', async (route) => {
            await gate;
            await route.continue();
        });
        await page.goto('/');

        await button(page).click();
        await expect(button(page)).toBeDisabled();
        await expect(button(page)).toHaveAttribute('aria-busy', 'true');
        const wrapped = written(page, '/wrap-up');
        release();
        await wrapped;
        await expect(page.getByTestId('toast').filter({ hasText: 'Day wrapped up: 1 task moved to tomorrow.' })).toBeVisible();
    });

    test('keeps the button busy while the undo is still running after the list came back', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const titles = [1, 2, 3].map((n) => unique(`Chore ${n}`));
        for (const title of titles) await todayTask(page, title);
        await page.goto('/');
        const wrapped = written(page, '/wrap-up');
        await button(page).click();
        await wrapped;
        const toast = page.getByTestId('toast').filter({ hasText: 'Day wrapped up: 3 tasks moved to tomorrow.' });
        await expect(toast).toBeVisible();
        await holdToasts(page);
        await expect(button(page)).toHaveCount(0);

        let release;
        const gate = new Promise((resolve) => { release = resolve; });
        let plans = 0;
        await page.route('**/api/tasks/*/plan', async (route) => {
            if (++plans > 1) await gate;
            await route.continue();
        });
        const undone = written(page, '/plan', 3);
        await toast.getByRole('button', { name: 'Undo' }).click();
        await expect(button(page)).toBeVisible();
        await expect(button(page)).toBeDisabled();
        await expect(button(page)).toHaveAttribute('aria-busy', 'true');
        release();
        await undone;
        await expect(page.getByTestId('toast').filter({ hasText: 'Back as before.' })).toBeVisible();
        await expect(button(page)).toBeEnabled();
        await expect.poll(() => plannedDays(page, titles)).toEqual(Array(3).fill(parisDay(0)));
    });
});
