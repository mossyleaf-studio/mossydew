import { expect, test } from '@playwright/test';
import { row, signInWithAccount, unique } from './support/session.js';
import { seedCardFirst } from './support/adhd.js';

async function freshAccount(page) {
    const account = unique('time').replace(' ', '-');
    await page.goto('/login');
    await signInWithAccount(page, account, { email: `${account}@mossyleaf.test`, name: 'Ada' });
    await page.waitForURL('/');
}

async function switchAdhdOn(page) {
    await page.goto('/settings');
    const saved = page.waitForResponse((response) => response.url().endsWith('/api/me/adhd-mode'));
    await page.getByRole('switch', { name: 'ADHD mode' }).click();
    await saved;
}

async function todayTask(page, title, minutes = null) {
    const created = await page.request.post('/api/tasks', { data: { title, plan: 'today' } });
    expect(created.ok()).toBeTruthy();
    const { id } = await created.json();
    if (minutes) expect((await page.request.post(`/api/tasks/${id}/estimate`, { data: { minutes } })).ok()).toBeTruthy();
    return id;
}

async function dayOf(page, minutes) {
    for (const [index, value] of minutes.entries()) await todayTask(page, unique(`Task ${index}`), value);
    await page.goto('/');
}

const touchHeight = async (page, locator) => {
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    return (await locator.evaluate((element) => element.offsetHeight)) / rem;
};
const total = (page) => page.locator('.day-budget__total');
const note = (page) => page.getByText("That's a full day. Want to move something to tomorrow?");

test.describe('Duration and day budget', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    test('pick a duration in the editor, see it on the row, clear it', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const title = unique('Vet');
        await seedCardFirst(page);
        await todayTask(page, title);
        await page.goto('/');

        const edit = async () => {
            await row(page, title).getByRole('button', { name: title, exact: true }).click();
            return page.getByRole('dialog');
        };
        const dialog = await edit();
        const chip = dialog.getByRole('group', { name: 'Duration' }).getByRole('button', { name: '1 h' });
        expect(await touchHeight(page, chip)).toBeGreaterThanOrEqual(2.74);
        await chip.click();
        await dialog.getByRole('button', { name: 'Save' }).click();
        await expect(row(page, title).getByRole('img', { name: 'Takes about 1 h' })).toBeVisible();

        const again = await edit();
        const selected = again.getByRole('group', { name: 'Duration' }).getByRole('button', { name: '1 h' });
        await expect(selected).toHaveAttribute('aria-pressed', 'true');
        await selected.click();
        await again.getByRole('button', { name: 'Save' }).click();
        await expect(row(page, title).getByRole('img', { name: /Takes about/ })).toHaveCount(0);
    });

    test('Today shows the planned total, without a note under 5 hours', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        await dayOf(page, [120, 120, 30, null]);

        await expect(total(page)).toHaveText('About 4 h 30 min planned. 1 task has no duration.');
        await expect(note(page)).toHaveCount(0);
    });

    test('over 5 hours the note suggests the last task and moves it to tomorrow', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        await dayOf(page, [120, 120, 30, null]);
        const last = unique('Last one');
        await todayTask(page, last, 60);
        await page.goto('/');

        await expect(note(page)).toBeVisible();
        await expect(page.getByText(`Maybe “${last}” (1 h)?`)).toBeVisible();
        const move = page.getByRole('button', { name: `Move “${last}” to tomorrow` });
        expect(await touchHeight(page, move)).toBeGreaterThanOrEqual(2.74);
        const planned = page.waitForResponse((response) => response.url().endsWith('/plan') && response.ok());
        await move.focus();
        await page.keyboard.press('Enter');
        await planned;
        await expect(total(page)).toBeFocused();

        await expect(row(page, last)).toHaveCount(0);
        await expect(total(page)).toHaveText('About 4 h 30 min planned. 1 task has no duration.');
        await expect(note(page)).toHaveCount(0);
    });

    test('No, keep my day hides the note for the rest of the day', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        await dayOf(page, [240, 120]);

        await page.getByRole('button', { name: 'No, keep my day' }).click();
        await expect(note(page)).toHaveCount(0);
        await expect(total(page)).toBeFocused();

        await page.reload();
        await expect(total(page)).toHaveText('About 6 h planned.');
        await expect(note(page)).toHaveCount(0);
    });

    test('Focus: an estimate gives the timer a matching chip', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const title = unique('Draft');
        await seedCardFirst(page);
        const id = await todayTask(page, title);

        await page.goto(`/focus/${id}`);
        const saved = page.waitForResponse((response) => response.url().endsWith('/estimate') && response.ok());
        await page.getByRole('group', { name: 'How long will it take?' }).getByRole('button', { name: '2 h' }).click();
        await saved;
        await page.getByRole('group', { name: 'How long', exact: true }).getByRole('button', { name: '2 h' }).click();
        await expect(page.getByRole('button', { name: 'Start 2 h' })).toBeVisible();

        await page.goto('/');
        await expect(row(page, title).getByRole('img', { name: 'Takes about 2 h' })).toBeVisible();
    });

    test('Focus: a set estimate opens as one line with Change', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const id = await todayTask(page, unique('Draft'), 120);
        await page.goto(`/focus/${id}`);

        const chips = page.getByRole('group', { name: 'How long will it take?' });
        await expect(page.getByText('Takes about 2 h')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Change the duration' })).toBeVisible();
        await expect(chips).toHaveCount(0);
        await page.getByRole('button', { name: 'Change the duration' }).click();
        await expect(chips.getByRole('button', { name: '2 h' })).toHaveAttribute('aria-pressed', 'true');
        await expect(chips.getByRole('button', { name: '2 h' })).toBeFocused();

        const saved = page.waitForResponse((response) => response.url().endsWith('/estimate') && response.ok());
        await chips.getByRole('button', { name: '1 h' }).click();
        await saved;
        await expect(chips).toBeVisible();
        await expect(chips.getByRole('button', { name: '1 h' })).toHaveAttribute('aria-pressed', 'true');

        await page.reload();
        await expect(page.getByText('Takes about 1 h')).toBeVisible();
        await expect(chips).toHaveCount(0);
    });

    test('B13: estimate taps are sent in series and the last tap wins', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const id = await todayTask(page, unique('Draft'));
        await page.goto(`/focus/${id}`);
        const sent = [];
        let release;
        const gate = new Promise((resolve) => { release = resolve; });
        await page.route('**/api/tasks/*/estimate', async (route) => {
            sent.push(route.request().postDataJSON().minutes);
            if (sent.length === 1) await gate;
            await route.continue();
        });
        const chips = page.getByRole('group', { name: 'How long will it take?' });
        expect(await touchHeight(page, chips.getByRole('button').first())).toBeGreaterThanOrEqual(2.74);
        await expect(chips.getByRole('button').first()).toHaveClass(/chip/);

        await chips.getByRole('button', { name: '1 h' }).click();
        await chips.getByRole('button', { name: '30 min' }).click();
        await chips.getByRole('button', { name: '2 h' }).click();
        await expect(chips.getByRole('button', { name: '2 h' })).toHaveAttribute('aria-pressed', 'true');
        const last = page.waitForResponse((response) => response.url().endsWith('/estimate') && response.request().postDataJSON().minutes === 120);
        release();
        await last;

        expect(sent).toEqual([60, 120]);
        await expect(chips.getByRole('button', { name: '2 h' })).toHaveAttribute('aria-pressed', 'true');
        await page.reload();
        await expect(page.getByText('Takes about 2 h')).toBeVisible();
        await expect(chips).toHaveCount(0);
    });

    test('B13: a failed last tap shows the stored value', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const id = await todayTask(page, unique('Draft'));
        await page.goto(`/focus/${id}`);
        const chips = page.getByRole('group', { name: 'How long will it take?' });
        const stored = page.waitForResponse((response) => response.url().endsWith('/estimate') && response.ok());
        await chips.getByRole('button', { name: '1 h' }).click();
        await stored;

        await page.route('**/api/tasks/*/estimate', (route) => route.fulfill({ status: 500 }));
        await chips.getByRole('button', { name: '2 h' }).click();

        await expect(page.getByTestId('toast').first()).toBeVisible();
        await expect(chips.getByRole('button', { name: '1 h' })).toHaveAttribute('aria-pressed', 'true');
        await expect(chips.getByRole('button', { name: '2 h' })).toHaveAttribute('aria-pressed', 'false');
    });

    test('ADHD mode off: no duration anywhere', async ({ page }) => {
        await freshAccount(page);
        const title = unique('Quiet');
        await todayTask(page, title, 240);
        await todayTask(page, unique('Quiet too'), 120);
        await page.goto('/');

        await expect(row(page, title)).toBeVisible();
        await expect(page.locator('.day-budget')).toHaveCount(0);
        await expect(page.getByRole('img', { name: /Takes about/ })).toHaveCount(0);
        await row(page, title).getByRole('button', { name: title, exact: true }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await expect(page.getByRole('group', { name: 'Duration' })).toHaveCount(0);
    });
});
