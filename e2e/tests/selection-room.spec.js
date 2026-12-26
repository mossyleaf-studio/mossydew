import { expect, test } from './support/test.js';
import { freshAccount } from './support/adhd.js';
import { adhdOn, seedTasks } from './support/scroll.js';

const PHONE = { width: 390, height: 844 };

const rows = (page) => page.locator('.shell__main .task-row');
const bar = (page) => page.locator('.bulk-bar:not(.bulk-bar-leave-active)');
const select = (row) => row.locator('.task-row__title').click({ modifiers: ['ControlOrMeta'] });
const paddingBottom = (page) => page.locator('#main').evaluate((element) => parseFloat(getComputedStyle(element).paddingBottom));
const scrolled = (page) => page.evaluate(() => document.getElementById('main').scrollTop + window.scrollY);
const scrollToEnd = (page) => page.evaluate(() => {
    for (const element of [document.getElementById('main'), document.scrollingElement]) element.scrollTop = element.scrollHeight;
});
const top = (locator) => locator.evaluate((element) => element.getBoundingClientRect().top);

const room = (page) => page.evaluate(() => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const main = document.getElementById('main');
    const shown = document.querySelector('.bulk-bar');
    const space = parseFloat(getComputedStyle(main).paddingBottom);
    return (space - parseFloat(getComputedStyle(shown).bottom) - shown.offsetHeight) / rem;
});

async function expectRoom(page) {
    await expect(async () => {
        const gap = await room(page);
        expect(gap).toBeGreaterThanOrEqual(0);
        expect(gap).toBeLessThanOrEqual(2);
    }).toPass({ timeout: 5000 });
}

async function expectAboveBar(page, locator) {
    await expect(async () => {
        await scrollToEnd(page);
        const box = await locator.boundingBox();
        expect(box.y + box.height).toBeLessThanOrEqual((await bar(page).boundingBox()).y);
    }).toPass({ timeout: 5000 });
}

async function longInbox(page, count = 20) {
    await seedTasks(page, count, () => ({}));
    await page.goto('/inbox');
    await expect(rows(page)).toHaveCount(count);
}

test.beforeEach(async ({ page }) => {
    await freshAccount(page);
});

test.describe('phone', () => {
    test.use({ viewport: PHONE, hasTouch: true });

    test('the last row of a long list is reached above the selection bar', async ({ page }) => {
        await longInbox(page);
        const usual = await paddingBottom(page);
        const last = rows(page).last();

        await page.locator('.page-header').getByRole('button', { name: 'Select', exact: true }).tap();
        expect(await paddingBottom(page)).toBe(usual);
        const before = await top(rows(page).first());
        await rows(page).first().locator('.task-row__title').tap();
        await expect(bar(page)).toBeVisible();
        expect(await top(rows(page).first())).toBe(before);

        await expectAboveBar(page, last);
        await expectRoom(page);
        await last.locator('.task-row__title').tap();
        await expect(last).toHaveClass(/task-row--selected/);

        await bar(page).getByRole('button', { name: 'Deselect all' }).tap();
        await expect.poll(() => paddingBottom(page)).toBe(usual);
    });

    test('the list settles down when the bar leaves at the very end, and stays put higher up', async ({ page }) => {
        await longInbox(page);
        await select(rows(page).first());
        await expectRoom(page);
        await page.evaluate(() => window.scrollTo(0, 200));
        await page.keyboard.press('Escape');
        await expect(page.locator('.bulk-bar')).toHaveCount(0);
        expect(await scrolled(page)).toBe(200);

        await select(rows(page).first());
        await expectRoom(page);
        await scrollToEnd(page);
        const end = await scrolled(page);
        await page.evaluate(() => {
            window.seen = [];
            const sample = () => {
                window.seen.push(window.scrollY);
                if (window.seen.length < 40) requestAnimationFrame(sample);
            };
            requestAnimationFrame(sample);
        });
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => window.seen.length === 40);
        const seen = await page.evaluate(() => window.seen);
        expect(seen.at(-1)).toBeLessThan(end);
        expect(seen.some((value) => value < end && value > seen.at(-1))).toBe(true);
    });

    test('the room follows a bar wrapped by French, the cozy design, ADHD buttons and the width', async ({ page }) => {
        expect((await page.request.put('/api/me/language', { data: { language: 'fr' } })).ok()).toBeTruthy();
        expect((await page.request.put('/api/me/design', { data: { design: 'cozy' } })).ok()).toBeTruthy();
        await adhdOn(page);
        await longInbox(page);
        await select(rows(page).first());

        for (const width of [390, 320, 768, 769, 800, 1440, 390]) {
            await page.setViewportSize({ width, height: 844 });
            await expectRoom(page);
            await expectAboveBar(page, rows(page).last());
        }
    });

    test('the matrix tray and a quadrant end can be brought above the bar', async ({ page }) => {
        await seedTasks(page, 16, (index) => (index < 8 ? {} : { quadrant: 'eliminate' }));
        await page.goto('/matrix');
        await expect(rows(page)).toHaveCount(16);
        await select(rows(page).first());
        await expectRoom(page);
        await expectAboveBar(page, page.locator('.matrix__tray'));

        const lastOfQuadrant = page.locator('.matrix__zone--eliminate .task-row').last();
        await lastOfQuadrant.evaluate((element) => element.scrollIntoView({ block: 'end' }));
        const box = await lastOfQuadrant.boundingBox();
        expect(box.y + box.height).toBeLessThanOrEqual((await bar(page).boundingBox()).y);
    });

    test('a row focused with the keyboard is not behind the bar', async ({ page }) => {
        await longInbox(page);
        await select(rows(page).first());
        await expectRoom(page);
        await page.evaluate(() => window.scrollTo(0, 0));
        await rows(page).first().focus();

        const reached = new Set();
        for (let press = 0; press < 120 && reached.size < 20; press += 1) {
            await page.keyboard.press('Tab');
            const focused = await page.evaluate(() => {
                const row = document.activeElement.closest('.task-row');
                return row && {
                    id: row.dataset.task,
                    hidden: document.activeElement.getBoundingClientRect().bottom > document.querySelector('.bulk-bar').getBoundingClientRect().top,
                };
            });
            if (!focused) continue;
            expect(focused.hidden).toBe(false);
            reached.add(focused.id);
        }
        expect(reached.size).toBe(20);
    });
});

for (const viewport of [{ width: 820, height: 1180 }, { width: 1440, height: 900 }]) {
    test.describe(`${viewport.width}px`, () => {
        test.use({ viewport });

        for (const adhd of [false, true]) {
            test(`the last row clears the bar, ADHD mode ${adhd ? 'on' : 'off'}`, async ({ page }) => {
                if (adhd) await adhdOn(page);
                await longInbox(page, 30);
                await select(rows(page).first());
                await expectRoom(page);
                await expectAboveBar(page, rows(page).last());
            });
        }

        test('a list that fits the screen scrolls enough to clear the bar', async ({ page }) => {
            await longInbox(page, 4);
            const last = await rows(page).last().boundingBox();
            await page.setViewportSize({ width: viewport.width, height: Math.ceil(last.y + last.height) + 16 });
            await select(rows(page).first());
            await expectAboveBar(page, rows(page).last());
        });
    });
}

test('dragging the selection keeps the room it had', async ({ page }) => {
    await longInbox(page, 3);
    await select(rows(page).first());
    await expectRoom(page);
    await page.waitForTimeout(300);
    const before = await paddingBottom(page);

    const from = await rows(page).first().boundingBox();
    await page.mouse.move(from.x + 100, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 200, from.y + from.height, { steps: 5 });
    await expect(bar(page).locator('.bulk-bar__count')).toContainText('Moving');
    await page.waitForTimeout(300);
    expect(await paddingBottom(page)).toBe(before);
    await page.mouse.up();
});
