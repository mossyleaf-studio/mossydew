import { expect, test } from './support/test.js';
import { holdToasts, row, unique, written } from './support/session.js';
import { MIN_TOUCH_REM, freshAccount, parisDay, seedTask, touchHeight } from './support/adhd.js';

const button = (page) => page.getByRole('button', { name: 'Wrap up the day' });
const toast = (page, text) => page.getByTestId('toast').filter({ hasText: text });
const plannedDay = async (page, title) => (await (await page.request.get('/api/matrix')).json()).find((task) => task.title === title).plannedOn;

test.describe('Wrap up the day with ADHD mode off', () => {
    test('moves only the task that can wait, and Undo brings it back', async ({ page }) => {
        await freshAccount(page);
        const chore = unique('Water the ferns');
        const rent = unique('Pay the rent');
        const old = unique('Old chore');
        await seedTask(page, chore, { plan: 'today' });
        await seedTask(page, rent, { plan: 'today', dueOn: parisDay(0) });
        await seedTask(page, old, { plan: 'date', planDate: parisDay(-2) });
        await page.goto('/');

        const hint = page.getByText('1 task moves to tomorrow. Due tasks stay on today.');
        await expect(hint).toBeVisible();
        await expect(button(page)).toHaveAttribute('aria-describedby', (await hint.getAttribute('id')) ?? '');
        const bottom = (await button(page).boundingBox()).y;
        expect((await row(page, rent).boundingBox()).y).toBeLessThan(bottom);
        expect((await page.getByText('Planned for earlier days').boundingBox()).y).toBeGreaterThan(bottom);

        const wrapped = written(page, '/wrap-up');
        await button(page).click();
        await wrapped;
        const done = toast(page, 'Day wrapped up: 1 task moved to tomorrow. 1 due task stays on today.');
        await expect(done).toBeVisible();
        await holdToasts(page);
        await expect(row(page, chore)).toHaveCount(0);
        await expect(row(page, rent)).toBeVisible();
        await expect(row(page, old)).toBeVisible();
        await expect(page.getByRole('button', { name: 'Move all to today' })).toBeVisible();
        await expect(button(page)).toHaveCount(0);
        expect(await plannedDay(page, chore)).toBe(parisDay(1));
        expect(await plannedDay(page, rent)).toBe(parisDay(0));
        expect(await plannedDay(page, old)).toBe(parisDay(-2));

        const undone = written(page, '/plan');
        await done.getByRole('button', { name: 'Undo' }).click();
        await undone;
        await expect(toast(page, 'Back as before.')).toBeVisible();
        await expect(row(page, chore)).toBeVisible();
        await expect(button(page)).toBeVisible();
        expect(await plannedDay(page, chore)).toBe(parisDay(0));
    });

    test('empties Today from the keyboard, focuses the title and can be undone', async ({ page }) => {
        await freshAccount(page);
        const chore = unique('Water the ferns');
        await seedTask(page, chore, { plan: 'today' });
        await page.goto('/');

        await button(page).focus();
        const wrapped = written(page, '/wrap-up');
        await button(page).press('Enter');
        await wrapped;
        const done = toast(page, 'Day wrapped up: 1 task moved to tomorrow.');
        await expect(done).toBeVisible();
        await holdToasts(page);
        await expect(page.getByText('Nothing planned today')).toBeVisible();
        await expect(button(page)).toHaveCount(0);
        await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeFocused();

        const undone = written(page, '/plan');
        await done.getByRole('button', { name: 'Undo' }).click();
        await undone;
        await expect(row(page, chore)).toBeVisible();
        await expect(button(page)).toBeVisible();
    });

    test('is absent when only due, earlier or done tasks are left', async ({ page }) => {
        await freshAccount(page);
        await page.goto('/');
        await expect(page.getByText('Nothing planned today')).toBeVisible();
        await expect(button(page)).toHaveCount(0);

        await seedTask(page, unique('Pay the rent'), { plan: 'today', dueOn: parisDay(0) });
        await seedTask(page, unique('Old chore'), { plan: 'date', planDate: parisDay(-2) });
        const finished = await seedTask(page, unique('Done chore'), { plan: 'today' });
        expect((await page.request.post(`/api/tasks/${finished}/complete`)).ok()).toBeTruthy();
        await page.goto('/');
        await expect(page.getByText('Planned for earlier days')).toBeVisible();
        await expect(button(page)).toHaveCount(0);
    });

    test('is quiet before 17:00 and emphasised from 17:00 in the user’s time zone', async ({ page }) => {
        await freshAccount(page);
        expect((await page.request.patch('/api/me/settings', { data: { timezone: 'UTC' } })).ok()).toBeTruthy();
        await seedTask(page, unique('Water the ferns'), { plan: 'today' });
        const day = new Date().toISOString().slice(0, 10);
        await page.clock.install({ time: new Date(`${day}T16:59:30Z`) });
        await page.goto('/');

        await expect(button(page)).toHaveClass(/button--ghost/);
        await page.clock.fastForward('01:00');
        await expect(button(page)).toHaveClass(/button--secondary/);
    });

    test('ignores a second press, and on failure moves nothing and takes focus back', async ({ page }) => {
        await freshAccount(page);
        const chore = unique('Water the ferns');
        await seedTask(page, chore, { plan: 'today' });
        let release;
        const gate = new Promise((resolve) => { release = resolve; });
        await page.route('**/api/tasks/today/wrap-up', async (route) => {
            await gate;
            await route.fulfill({ status: 500, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'Nope, not today.' }) });
        });
        await page.goto('/');

        await button(page).click();
        await expect(button(page)).toBeDisabled();
        await expect(button(page)).toHaveAttribute('aria-busy', 'true');
        release();
        await expect(toast(page, 'Nope, not today.')).toBeVisible();
        await expect(button(page)).toBeFocused();
        await expect(row(page, chore)).toBeVisible();
        expect(await plannedDay(page, chore)).toBe(parisDay(0));
    });

    for (const count of [1, 14]) {
        test(`on a phone the pill covers neither the button nor its hint, with ${count} task(s)`, async ({ page }) => {
            await page.setViewportSize({ width: 390, height: 700 });
            await freshAccount(page);
            for (let index = 1; index <= count; index += 1) await seedTask(page, `Line ${index}`, { plan: 'today' });
            await page.goto('/');
            await expect(button(page)).toBeVisible();
            expect(await touchHeight(page, button(page))).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
            await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
            const gap = async (locator) => (await page.getByTestId('brain-dump').boundingBox()).y - await locator.evaluate((element) => element.getBoundingClientRect().bottom);
            await expect.poll(() => gap(button(page))).toBeGreaterThanOrEqual(0);
            expect(await gap(page.getByText(/to tomorrow\./))).toBeGreaterThanOrEqual(0);
        });
    }
});
