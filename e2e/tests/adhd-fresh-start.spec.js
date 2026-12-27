import { expect, test } from './support/test.js';
import { holdToasts, row, signInFast, unique, written } from './support/session.js';
import { parisDay, seedCardFirst } from './support/adhd.js';

async function signInFresh(page) {
    const account = unique('fresh').replace(' ', '-');
    await signInFast(page, account, { email: `${account}@mossyleaf.test`, name: 'Ada' });
}

async function seed(page, title, data = {}) {
    const response = await page.request.post('/api/tasks', { data: { title, ...data } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id;
}

const earlier = { plan: 'date', planDate: parisDay(-3) };

async function adhdOn(page) {
    expect((await page.request.patch('/api/me/settings', { data: { adhdMode: true } })).ok()).toBeTruthy();
    await page.goto('/');
}

const waiting = (page, count) => page.getByRole('button', { name: `Waiting from earlier days, ${count}` });

async function freshStart(page, option) {
    await page.getByRole('button', { name: 'Fresh start' }).click();
    await page.getByRole('dialog', { name: 'Fresh start' }).getByRole('button', { name: option }).click();
}

test('with ADHD mode off, past deadlines stay red and Move all to today stays', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Late vet', { dueOn: parisDay(-1) });
    await seed(page, 'Old one', earlier);
    await page.goto('/');

    const due = row(page, 'Late vet').locator('.task-row__due');
    await expect(due).toHaveClass(/task-row__due--overdue/);
    await expect(due).toHaveText(/^Due /);
    await expect(page.getByRole('heading', { name: 'Planned for earlier days' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Move all to today' })).toBeVisible();

    await page.goto('/stats');
    await expect(page.locator('.stat-tile', { hasText: 'Overdue' })).toHaveClass(/stat-tile--alert/);
});

test('with ADHD mode on, a past deadline reads Was due, without red, and stats stay calm', async ({ page }) => {
    await signInFresh(page);
    await seedCardFirst(page);
    await seed(page, 'Late vet', { dueOn: parisDay(-1) });
    const lateDone = await seed(page, 'Late done', { dueOn: parisDay(-1) });
    expect((await page.request.post(`/api/tasks/${lateDone}/complete`)).ok()).toBeTruthy();
    await adhdOn(page);

    const due = row(page, 'Late vet').locator('.task-row__due');
    await expect(due).toHaveText(/^Was due yesterday, /);
    await expect(due).not.toHaveClass(/overdue/);

    await page.goto('/all');
    await expect(row(page, 'Late vet').locator('.task-row__due')).toHaveText(/^Was due yesterday, /);
    await expect(row(page, 'Late vet').locator('.task-row__due')).not.toHaveClass(/overdue/);

    await page.goto('/stats');
    await expect(page.locator('.stat-tile', { hasText: 'Past their deadline' })).not.toHaveClass(/stat-tile--alert/);
    await expect(page.locator('.on-time__detail')).toHaveText('0 on time · 1 after the deadline');
});

test('Waiting from earlier days is folded below today and brings them all to today, with undo', async ({ page }) => {
    await signInFresh(page);
    await seedCardFirst(page);
    await seed(page, 'Today task', { plan: 'today' });
    await seed(page, 'Old 1', earlier);
    await seed(page, 'Old 2', earlier);
    await adhdOn(page);

    const toggle = waiting(page, 2);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).not.toHaveAttribute('aria-controls');
    await expect(row(page, 'Old 1')).toHaveCount(0);
    const todayBox = await row(page, 'Today task').boundingBox();
    const toggleBox = await toggle.boundingBox();
    expect(todayBox.y).toBeLessThan(toggleBox.y);

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const controls = await toggle.getAttribute('aria-controls');
    await expect(page.locator(`[id="${controls}"]`)).toHaveCount(1);
    await expect(row(page, 'Old 1')).toBeVisible();

    const fresh = page.getByRole('button', { name: 'Fresh start' });
    const freshBox = await fresh.boundingBox();
    await fresh.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Fresh start' });
    await expect(dialog.getByRole('button', { name: /^Bring them all to today/ })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: /^Spread them over the next days/ })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(fresh).toBeFocused();

    await fresh.click();
    for (const option of await dialog.getByRole('button', { name: /^(Bring|Spread|Unplan)/ }).all()) await expect(option).toHaveClass(/option-card/);
    for (const box of [toggleBox, freshBox, ...(await Promise.all((await dialog.getByRole('button', { name: /^(Bring|Spread|Unplan)/ }).all()).map((option) => option.boundingBox())))]) {
        expect(box.height).toBeGreaterThanOrEqual(44);
    }

    const brought = written(page, '/plan-today');
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await brought;
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeFocused();
    const toast = page.getByTestId('toast');
    await expect(toast).toContainText('2 tasks brought to today.');
    await holdToasts(page);
    await expect(toggle).toHaveCount(0);
    await expect(row(page, 'Old 1')).toBeVisible();
    await expect(row(page, 'Old 2')).toBeVisible();

    const undone = written(page, '/plan', 2);
    await toast.getByRole('button', { name: 'Undo' }).click();
    await undone;
    await expect(page.getByTestId('toast').filter({ hasText: 'Back as before.' })).toBeVisible();
    await expect(waiting(page, 2)).toBeVisible();
    await expect(waiting(page, 2)).toHaveAttribute('aria-expanded', 'false');
});

test('Spread plans three a day from tomorrow, with undo', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'S1', { ...earlier, quadrant: 'do_first' });
    await seed(page, 'S2', { ...earlier, quadrant: 'schedule' });
    await seed(page, 'S3', { ...earlier, quadrant: 'delegate' });
    await seed(page, 'S4', { ...earlier, quadrant: 'eliminate' });
    await adhdOn(page);

    const spread = written(page, '/earlier/spread');
    await freshStart(page, /^Spread them over the next days/);
    await spread;
    const toast = page.getByTestId('toast').filter({ hasText: '4 tasks spread over the next days, from tomorrow.' });
    await expect(toast).toBeVisible();
    await holdToasts(page);

    await page.locator('.shell__rail').getByRole('link', { name: 'Tasks', exact: true }).click();
    await page.getByRole('navigation', { name: 'Task views' }).getByRole('link', { name: 'Upcoming', exact: true }).click();
    const days = page.locator('.upcoming__day');
    for (const title of ['S1', 'S2', 'S3']) await expect(days.nth(1).locator('.task-row', { hasText: title })).toBeVisible();
    await expect(days.nth(2).locator('.task-row', { hasText: 'S4' })).toBeVisible();

    const undone = written(page, '/plan', 4);
    await toast.getByRole('button', { name: 'Undo' }).click();
    await undone;
    await expect(page.getByTestId('toast').filter({ hasText: 'Back as before.' })).toBeVisible();
    await expect(days.nth(1).locator('.task-row', { hasText: 'S1' })).toHaveCount(0);
    await page.getByRole('link', { name: /^Today/ }).first().click();
    await expect(waiting(page, 4)).toBeVisible();
});

test('Unplan removes their day, keeps them in the inbox, with undo', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'U1', earlier);
    await seed(page, 'U2', earlier);
    await adhdOn(page);

    const unplanned = written(page, '/plan', 2);
    await freshStart(page, /^Unplan them/);
    await unplanned;
    const toast = page.getByTestId('toast').filter({ hasText: '2 tasks now have no day.' });
    await expect(toast).toBeVisible();
    await holdToasts(page);
    await expect(page.getByRole('button', { name: /^Waiting from earlier days/ })).toHaveCount(0);

    await page.getByRole('link', { name: /^Inbox/ }).first().click();
    await expect(row(page, 'U1')).toBeVisible();
    await expect(row(page, 'U2')).toBeVisible();

    const undone = written(page, '/plan', 2);
    await toast.getByRole('button', { name: 'Undo' }).click();
    await undone;
    await expect(page.getByTestId('toast').filter({ hasText: 'Back as before.' })).toBeVisible();
    await page.getByRole('link', { name: /^Today/ }).first().click();
    await expect(waiting(page, 2)).toBeVisible();
});

test('B2: Fresh start runs one at a time', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'U1', earlier);
    await seed(page, 'U2', earlier);
    await adhdOn(page);
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await page.route('**/api/tasks/*/plan', async (route) => {
        await gate;
        await route.continue();
    });

    await freshStart(page, /^Unplan them/);
    const fresh = page.getByRole('button', { name: 'Fresh start' });
    await expect(fresh).toBeDisabled();
    await expect(fresh).toHaveAttribute('aria-busy', 'true');

    const unplanned = written(page, '/plan', 2);
    release();
    await unplanned;
    const toast = page.getByTestId('toast').filter({ hasText: '2 tasks now have no day.' });
    await expect(toast).toBeVisible();
    const undone = written(page, '/plan', 2);
    await toast.getByRole('button', { name: 'Undo' }).click();
    await undone;
    await expect(waiting(page, 2)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fresh start' })).toBeEnabled();
});

test('B3: a partial Unplan keeps its Undo for the tasks that went through', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'P1', earlier);
    await seed(page, 'P2', earlier);
    await seed(page, 'P3', earlier);
    await adhdOn(page);
    let calls = 0;
    await page.route('**/api/tasks/*/plan', (route) => (++calls === 2 ? route.fulfill({ status: 500 }) : route.continue()));

    const unplanned = written(page, '/plan', 3);
    await freshStart(page, /^Unplan them/);
    await unplanned;
    await expect(page.getByTestId('toast').filter({ hasText: 'Applied to 2, failed for 1' })).toBeVisible();
    const toast = page.getByTestId('toast').filter({ hasText: '2 tasks now have no day.' });
    await expect(toast).toBeVisible();

    await holdToasts(page);
    const undone = written(page, '/plan', 2);
    await toast.getByRole('button', { name: 'Undo' }).click();
    await undone;
    await expect(page.getByTestId('toast').filter({ hasText: 'Back as before.' })).toBeVisible();
    await expect(waiting(page, 3)).toBeVisible();
});
