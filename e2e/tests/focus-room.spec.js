import { expect, test } from './support/test.js';
import { freshAccount, seedTask } from './support/adhd.js';
import { open } from './support/rows.js';
import { adhdOn, seedTasks } from './support/scroll.js';
import { frenchCozyToday, longInbox, tabbingScrollPadding, walkRowsBothWays, walkRowsWithSelectionBar, walkTodayBothWays } from './support/focus-room.js';

test.describe('phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('Tab and Shift+Tab go through a long Inbox without getting stuck or hidden', async ({ page }) => {
        test.slow();
        await freshAccount(page);
        await longInbox(page);
        await walkRowsBothWays(page);
    });

    test('Tab keeps every control of Today above the tab bar and the pill', async ({ page }) => {
        test.slow();
        await frenchCozyToday(page);
        for (const width of [320, 390]) {
            await page.setViewportSize({ width, height: 700 });
            await walkTodayBothWays(page);
        }
        const client = await page.context().newCDPSession(page);
        await client.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } });
        await page.setViewportSize({ width: 320, height: 700 });
        await walkTodayBothWays(page);
    });

    test('Tab through the selection bar keeps the rows above it and the page still', async ({ page }) => {
        test.slow();
        await freshAccount(page);
        await walkRowsWithSelectionBar(page);
    });

    test('a tap on the sun button adds to today and takes away, the rows showing it at every phone width', async ({ page }) => {
        await freshAccount(page);
        await longInbox(page);
        for (const width of [320, 390]) {
            await page.setViewportSize({ width, height: 844 });
            await expect(page.locator('.shell__main .task-row__sun:visible')).toHaveCount(20);
            const sun = page.locator('.shell__main .task-row__sun').first();
            for (const name of ['Remove from today', 'Add to today']) {
                await sun.tap();
                await expect(sun).toHaveAttribute('aria-label', name);
            }
        }
    });

    test('a click or a tap on a row behind the tab bar does not move the page', async ({ page }) => {
        await freshAccount(page);
        await longInbox(page);
        const row = page.locator('.shell__main .task-row').nth(10);
        await row.evaluate((element) => window.scrollBy(0, element.getBoundingClientRect().bottom - document.querySelector('.shell__tabs').getBoundingClientRect().top - 8));
        const before = await page.evaluate(() => window.scrollY);
        const left = (await row.boundingBox()).x + 4;
        const bottom = (await page.locator('.shell__tabs').boundingBox()).y - 24;
        await page.mouse.click(left, bottom);
        await expect(row).toBeFocused();
        expect(await page.evaluate(() => window.scrollY)).toBe(before);
        await page.evaluate(() => document.activeElement.blur());
        await page.touchscreen.tap(left, bottom);
        await page.waitForTimeout(200);
        expect(await page.evaluate(() => window.scrollY)).toBe(before);
    });

    test('closing the Plan menu of a row behind the pill does not move the page', async ({ page }) => {
        await freshAccount(page);
        await seedTasks(page, 10, (index) => ({ title: `Task 0${index}`, plan: 'today' }));
        await seedTasks(page, 10, (index) => ({ title: `Task 1${index}` }));
        await open(page, '/inbox');
        const row = page.locator('.shell__main .task-row').nth(10);
        const trigger = row.locator('.plan-menu__trigger');
        const choice = page.locator('.plan-menu').getByRole('button', { name: /^Today/ });
        for (const close of [() => choice.tap(), () => page.keyboard.press('Escape')]) {
            await trigger.evaluate((element) => {
                window.scrollBy(0, element.getBoundingClientRect().top - document.querySelector('.brain-dump--floating').getBoundingClientRect().top + 20);
                return new Promise((painted) => requestAnimationFrame(() => requestAnimationFrame(painted)));
            });
            const before = await page.evaluate(() => window.scrollY);
            const box = await trigger.boundingBox();
            await trigger.tap({ position: { x: box.width / 2, y: 8 } });
            await expect(choice).toBeVisible();
            await close();
            await expect(page.locator('.plan-menu')).toHaveCount(0);
            await expect(trigger).toBeFocused();
            expect(await page.evaluate(() => window.scrollY)).toBe(before);
            await expect(row.locator('.task-row__planned')).toBeVisible();
        }
    });

    test('the Focus page gets no room for a tab bar it does not show', async ({ page }) => {
        await freshAccount(page);
        await adhdOn(page);
        const id = await seedTask(page, 'Water the ferns', { plan: 'today' });
        await page.goto('/inbox');
        expect(await tabbingScrollPadding(page)).not.toBe('auto');
        await page.goto(`/focus/${id}`);
        await expect(page.locator('.focus h1')).toBeVisible();
        expect(await tabbingScrollPadding(page)).toBe('auto');
    });
});

test('on a wide screen Tab goes through a long Inbox, with no room added', async ({ page }) => {
    test.slow();
    await freshAccount(page);
    await longInbox(page);
    expect(await tabbingScrollPadding(page)).toBe('auto');
    await walkRowsBothWays(page, ['Tab']);
});

test('on a wide screen Tab keeps the rows above the selection bar', async ({ page }) => {
    test.slow();
    await freshAccount(page);
    await walkRowsWithSelectionBar(page);
});

for (const width of [390, 1440]) {
    test.describe(`This week at ${width}px`, () => {
        test.use({ viewport: { width, height: 844 }, hasTouch: width < 768 });

        const thisWeek = (page) => page.getByRole('button', { name: 'This week' }).first();
        const next = (page) => page.getByRole('button', { name: 'Next week' });

        test('a click or a tap opens no tooltip, Enter does', async ({ page }) => {
            await freshAccount(page);
            await page.goto('/upcoming?from=2030-01-07');
            if (width < 768) await thisWeek(page).tap();
            else await thisWeek(page).click();
            await expect(next(page)).toBeFocused();
            await page.waitForTimeout(500);
            await expect(page.getByRole('tooltip')).toHaveCount(0);

            await page.goto('/upcoming?from=2030-01-07');
            await thisWeek(page).focus();
            await page.keyboard.press('Enter');
            await expect(next(page)).toBeFocused();
            await expect(page.getByRole('tooltip')).toHaveText(/Next week/);
        });

        test('a click before the refusal arrives opens no tooltip', async ({ page }) => {
            await freshAccount(page);
            let release;
            const held = new Promise((resolve) => { release = resolve; });
            await page.route('**/api/tasks/upcoming?from=abc', async (route) => { await held; await route.continue(); });
            await page.goto('/upcoming?from=abc');
            await thisWeek(page).click();
            await expect(next(page)).toBeFocused();
            await page.waitForTimeout(500);
            await expect(page.getByRole('tooltip')).toHaveCount(0);
            release();
        });
    });
}
