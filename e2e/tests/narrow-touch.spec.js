import { expect, test } from './support/test.js';
import { dismissCelebration, freshAccount, seedCardFirst, seedTask, switchAdhdOn } from './support/adhd.js';
import { holdToasts, row, unique } from './support/session.js';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

test.beforeEach(async ({ page }) => {
    await freshAccount(page);
    await switchAdhdOn(page);
    await seedCardFirst(page);
});

test('a long word wraps on the finished screen of Focus', async ({ page }) => {
    const word = 'Pneumonoultramicroscopicsilicovolcanoconiosis';
    const id = await seedTask(page, word, { plan: 'today' });
    await page.goto(`/focus/${id}`);
    await page.getByRole('button', { name: 'Done', exact: true }).tap();

    const title = page.locator('.empty-state__title');
    await expect(title).toContainText(word);
    expect(await title.evaluate((element) => {
        const box = element.parentElement.getBoundingClientRect();
        const text = element.getBoundingClientRect();
        return element.scrollWidth <= element.clientWidth && text.left >= box.left && text.right <= box.right;
    })).toBeTruthy();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('a message button leaves the sheet under it open, without asking to discard', async ({ page }) => {
    const [done, edited] = [unique('Done'), unique('Edited')];
    for (const title of [done, edited]) await seedTask(page, title, { plan: 'today' });
    await page.goto('/');
    await row(page, done).getByRole('checkbox').tap();
    await holdToasts(page);
    await dismissCelebration(page);
    const undo = page.getByTestId('toast').locator('.toast__action');
    await row(page, edited).getByRole('button', { name: edited, exact: true }).tap();
    const editor = page.getByRole('dialog', { name: 'Edit task' });
    await editor.getByLabel('Title').fill(`${edited} again`);

    const reopened = page.waitForResponse((response) => response.url().endsWith('/reopen'));
    await undo.tap();
    await reopened;
    await expect(editor.getByLabel('Title')).toHaveValue(`${edited} again`);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);

    await page.touchscreen.tap(180, 20);
    await expect(page.getByRole('alertdialog')).toBeVisible();
});

test('closing a message leaves the celebrations and the menu drawer open', async ({ page }) => {
    const titles = [unique('First'), unique('Second'), unique('Third')];
    for (const title of titles) await seedTask(page, title, { plan: 'today' });
    await page.goto('/');
    await holdToasts(page);
    const complete = (title) => row(page, title).getByRole('checkbox').tap();
    const closeMessage = async () => {
        await page.getByTestId('toast').locator('.toast__close').tap();
        await expect(page.getByTestId('toast')).toHaveCount(0);
    };

    await complete(titles[0]);
    const achievement = page.getByRole('dialog', { name: 'New achievement' });
    await expect(achievement).toBeVisible();
    await closeMessage();
    await expect(achievement).toBeVisible();
    await dismissCelebration(page);

    await complete(titles[1]);
    await page.locator('.shell__tabs').getByRole('button', { name: 'Menu' }).tap();
    const menu = page.getByRole('dialog', { name: 'Menu' });
    await expect(menu).toBeVisible();
    await closeMessage();
    await expect(menu).toBeVisible();
    await menu.getByRole('button', { name: 'Close' }).tap();

    await page.route('**/api/tasks/*/complete', async (route) => {
        const response = await route.fetch();
        const body = await response.json();
        await route.fulfill({ response, json: { ...body, data: { ...body.data, leveledUpTo: 2 } } });
    });
    await complete(titles[2]);
    const levelUp = page.locator('.celebration--level-up');
    await expect(levelUp).toBeVisible();
    await closeMessage();
    await expect(levelUp).toBeVisible();
});
