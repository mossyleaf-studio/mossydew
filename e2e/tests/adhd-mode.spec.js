import { expect, test } from './support/test.js';
import { MIN_TOUCH_REM, freshAccount, touchHeight } from './support/adhd.js';
import { signInFast, unique } from './support/session.js';

test('ADHD mode is off until switched on in Settings and stays as chosen after a reload', async ({ page }) => {
    const account = unique('adhd').replace(' ', '-');
    await signInFast(page, account, { email: `${account}@mossyleaf.test`, name: 'Ada' });

    const html = page.locator('html');
    await expect(html).not.toHaveAttribute('data-adhd');

    await page.goto('/settings');
    const toggle = page.getByRole('switch', { name: 'ADHD mode' });
    await expect(toggle).not.toBeChecked();

    const savedOn = page.waitForResponse((response) => response.url().endsWith('/api/me/adhd-mode'));
    await toggle.click();
    await savedOn;
    await page.getByRole('dialog', { name: 'ADHD mode is on' }).getByRole('button', { name: 'Got it' }).click();
    await expect(toggle).toBeChecked();
    await expect(html).toHaveAttribute('data-adhd', 'on');

    await page.reload();
    await expect(toggle).toBeChecked();
    await expect(html).toHaveAttribute('data-adhd', 'on');

    const savedOff = page.waitForResponse((response) => response.url().endsWith('/api/me/adhd-mode'));
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await savedOff;
    await expect(html).not.toHaveAttribute('data-adhd');

    await page.reload();
    await expect(toggle).not.toBeChecked();
    await expect(html).not.toHaveAttribute('data-adhd');
});

const HINT = 'Next up, a Focus screen, Brain dump, a lighter day and no guilt for what slipped.';
const intro = (page, name = 'ADHD mode is on') => page.getByRole('dialog', { name });
const gotIt = (page) => intro(page).getByRole('button', { name: 'Got it' });
const modeSaved = (page) => page.waitForResponse((response) => response.url().endsWith('/api/me/adhd-mode'));

test.describe('ADHD mode intro (AD16)', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    test('switching on shows the intro once, Got it hands focus back to the switch, and only a new switch-on shows it again', async ({ page }) => {
        await freshAccount(page);
        await page.goto('/settings');
        const toggle = page.getByRole('switch', { name: 'ADHD mode' });
        const reopen = page.getByRole('button', { name: 'What ADHD mode changes' });
        await expect(page.locator('#settings-adhd-hint')).toHaveText(HINT);
        await expect(reopen).toHaveCount(0);

        await toggle.click();
        const dialog = intro(page);
        await expect(dialog).toBeVisible();
        for (const lead of ['Next up', 'Focus', 'Brain dump', 'A lighter day', 'No guilt']) await expect(dialog.locator('strong', { hasText: new RegExp(`^${lead}$`) })).toBeVisible();
        await expect(dialog).toContainText('Today and the home-screen widget start with one task to do now.');
        await expect(dialog).toContainText('Rows and buttons are bigger for touch. Switch it off here and everything goes back to how it was.');
        await expect(gotIt(page)).toBeFocused();
        await gotIt(page).click();
        await expect(dialog).toBeHidden();
        await expect(toggle).toBeFocused();
        await expect(page.locator('#settings-adhd-hint')).toHaveText(HINT);

        await page.reload();
        await expect(toggle).toBeChecked();
        await expect(intro(page)).toHaveCount(0);

        const saved = modeSaved(page);
        await toggle.click();
        await saved;
        await expect(toggle).not.toBeChecked();
        await expect(intro(page)).toHaveCount(0);
        await expect(reopen).toHaveCount(0);

        await toggle.click();
        await expect(intro(page)).toBeVisible();
        await gotIt(page).click();
        await expect(intro(page)).toBeHidden();
    });

    test('Escape and the close button close the intro the same way', async ({ page }) => {
        await freshAccount(page);
        await page.goto('/settings');
        const toggle = page.getByRole('switch', { name: 'ADHD mode' });
        await toggle.click();
        await expect(intro(page)).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(intro(page)).toBeHidden();
        await expect(toggle).toBeFocused();

        const saved = modeSaved(page);
        await toggle.click();
        await saved;
        await expect(toggle).not.toBeChecked();
        await toggle.click();
        await expect(intro(page)).toBeVisible();
        await intro(page).getByRole('button', { name: 'Close' }).click();
        await expect(intro(page)).toBeHidden();
        await expect(toggle).toBeFocused();
    });

    test('a failed save flips the switch back, shows the error and no intro', async ({ page }) => {
        await freshAccount(page);
        await page.goto('/settings');
        await page.route('**/api/me/adhd-mode', (route) => route.fulfill({ status: 500 }));
        const toggle = page.getByRole('switch', { name: 'ADHD mode' });
        await toggle.click();
        await expect(page.getByTestId('toast').first()).toBeVisible();
        await expect(toggle).not.toBeChecked();
        await expect(intro(page)).toHaveCount(0);
    });

    test('What ADHD mode changes reopens the same sheet, is touch-sized and gets focus back', async ({ page }) => {
        await freshAccount(page);
        expect((await page.request.put('/api/me/adhd-mode', { data: { enabled: true } })).ok()).toBeTruthy();
        await page.goto('/');
        await expect(intro(page)).toHaveCount(0);
        await page.goto('/settings');
        await expect(intro(page)).toHaveCount(0);
        const reopen = page.getByRole('button', { name: 'What ADHD mode changes' });
        await expect(reopen).toBeVisible();
        expect(await touchHeight(page, reopen)).toBeGreaterThanOrEqual(MIN_TOUCH_REM);
        await reopen.click();
        await expect(intro(page)).toBeVisible();
        await expect(gotIt(page)).toBeFocused();
        await gotIt(page).click();
        await expect(intro(page)).toBeHidden();
        await expect(reopen).toBeFocused();
    });
});

for (const viewport of [{ width: 820, height: 1180 }, { width: 1180, height: 820 }]) {
    for (const { language, open, title } of [{ language: 'en', open: 'What ADHD mode changes', title: 'ADHD mode is on' }, { language: 'fr', open: 'Ce que change le mode TDAH', title: 'Le mode TDAH est activé' }]) {
        test(`the intro fits ${viewport.width}x${viewport.height} in ${language} without scrolling`, async ({ page }) => {
            await page.setViewportSize(viewport);
            await freshAccount(page);
            expect((await page.request.put('/api/me/adhd-mode', { data: { enabled: true } })).ok()).toBeTruthy();
            await page.goto('/settings');
            await page.context().addCookies([{ name: 'locale', value: language, url: page.url() }]);
            await page.reload();
            await page.getByRole('button', { name: open }).click();
            await expect(intro(page, title)).toBeVisible();
            const panel = page.locator('.modal__panel');
            expect(await panel.evaluate((element) => element.scrollHeight <= element.clientHeight)).toBe(true);
            const box = await panel.boundingBox();
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.y).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
            expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
        });
    }
}
