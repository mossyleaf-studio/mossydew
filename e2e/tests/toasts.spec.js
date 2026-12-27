import { expect, test } from './support/test.js';
import { freshAccount, seedCardFirst, seedTask, switchAdhdOn, warmUp } from './support/adhd.js';
import { holdToasts, row, unique } from './support/session.js';
import { expectCleanWidths } from './support/layout.js';

const toast = (page, type) => page.locator(`.toast--${type}`);
const complete = (page, title) => row(page, title).getByRole('checkbox', { name: `Complete “${title}”` }).click();

async function save(page, url, data) {
    expect((await page.request.put(url, { data })).ok()).toBeTruthy();
}

test('each type of message starts with its own icon, from the chosen set', async ({ page }) => {
    await freshAccount(page);
    await warmUp(page);
    const [clue, broken] = [unique('Clue'), unique('Broken')];
    const clueId = await seedTask(page, clue, { plan: 'today', quadrant: 'schedule' });
    const brokenId = await seedTask(page, broken, { plan: 'today', quadrant: 'schedule' });
    await seedTask(page, unique('Later'), { plan: 'today' });
    await page.route(`**/api/tasks/${clueId}/complete`, async (route) => {
        const response = await route.fetch();
        const body = await response.json();
        await route.fulfill({ response, json: { ...body, data: { ...body.data, cluesRevealed: 1 } } });
    });
    await page.route(`**/api/tasks/${brokenId}/complete`, (route) => route.fulfill({ status: 500 }));
    await page.goto('/');

    await complete(page, clue);
    await expect(toast(page, 'info')).toBeVisible();
    await holdToasts(page);
    await complete(page, broken);
    await page.getByRole('button', { name: 'Wrap up the day' }).click();

    for (const [type, name] of [['success', 'circle-check-big'], ['error', 'triangle-alert'], ['info', 'info']]) {
        const icon = toast(page, type).locator('svg.toast__icon');
        await expect(icon).toHaveClass(new RegExp(`lucide-${name}`));
        await expect(icon).toHaveAttribute('aria-hidden', 'true');
    }
    await expect(toast(page, 'success').locator('.toast__action')).toHaveCSS('text-decoration-line', 'underline');
    await expect(toast(page, 'success')).toHaveCSS('width', '320px');
    await expect(toast(page, 'success')).toHaveCSS('border-left-width', '0px');

    const desktop = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 844 });
    const close = await toast(page, 'success').locator('.toast__close').boundingBox();
    expect(Math.min(close.width, close.height)).toBeGreaterThanOrEqual(43.9);
    await page.setViewportSize(desktop);

    await save(page, '/api/me/icons', { icons: 'phosphor' });
    const again = unique('Again');
    await seedTask(page, again, { plan: 'today', quadrant: 'schedule' });
    await page.route('**/api/tasks/*/complete', (route) => route.fulfill({ status: 500 }));
    await page.reload();
    await complete(page, again);
    await expect(toast(page, 'error').locator('svg.toast__icon')).toHaveAttribute('viewBox', '0 0 256 256');
});

async function longMessage(page, path = '/') {
    await freshAccount(page);
    await warmUp(page);
    if (path === '/') await seedCardFirst(page);
    const title = `${unique('Long')}`.padEnd(200, '_repotting_the_ferns').replaceAll(' ', '_');
    const id = await seedTask(page, title, { plan: 'today' });
    await switchAdhdOn(page);
    await page.goto(path === 'focus' ? `/focus/${id}` : path);
    return title;
}

for (const language of ['en', 'fr']) {
    test(`a long message with Undo shows in full and fits every width (${language})`, async ({ page }) => {
        test.slow();
        const title = await longMessage(page);
        await save(page, '/api/me/language', { language });
        await save(page, '/api/me/design', { design: 'cozy' });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/');
        await row(page, title).getByRole('checkbox').click();
        const message = page.getByTestId('toast');
        await expect(message).toBeVisible();
        await holdToasts(page);

        await expectCleanWidths(page, 'a long message');
        expect(await message.locator('.toast__message').evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);

        await page.setViewportSize({ width: 320, height: 640 });
        const [box, text, action, close, icon, tabs] = await Promise.all(['', '.toast__message', '.toast__action', '.toast__close', '.toast__icon']
            .map((part) => (part ? message.locator(part) : message).boundingBox())
            .concat(page.locator('.shell__tabs').first().boundingBox()));
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(320);
        expect(box.y + box.height).toBeLessThanOrEqual(tabs.y);
        expect(text.x + text.width).toBeLessThanOrEqual(action.x);
        expect(action.x + action.width).toBeLessThanOrEqual(close.x);
        expect(Math.min(action.width, action.height, close.width, close.height)).toBeGreaterThanOrEqual(43.9);
        expect(icon.y).toBeLessThan(text.y + 24);
        expect(close.y).toBeLessThan(box.y + 12);
    });
}

test('on Focus a long message stops at three lines and keeps the full text in its title', async ({ page }) => {
    const title = await longMessage(page, 'focus');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.focus__actions').getByRole('button', { name: 'Done', exact: true }).click();
    const message = page.getByTestId('toast').locator('.toast__message');

    await expect(message).toHaveCSS('-webkit-line-clamp', '3');
    await expect(message).toHaveAttribute('title', new RegExp(title));
});
