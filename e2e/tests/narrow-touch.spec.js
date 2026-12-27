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
