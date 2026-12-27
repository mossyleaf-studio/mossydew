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

const tabs = (page) => page.locator('.shell__tabs');

async function expectAboveTabs(page, locator, near = true) {
    await expect(async () => {
        const box = await locator.boundingBox();
        const gap = (await tabs(page).boundingBox()).y - box.y - box.height;
        expect(gap).toBeGreaterThanOrEqual(0);
        if (near) expect(gap).toBeLessThanOrEqual(16);
    }).toPass({ timeout: 5000 });
}

const expectTappable = (page) => bar(page).locator('button').evaluateAll((buttons) => buttons.every((button) => {
    const box = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
})).then((tappable) => expect(tappable).toBe(true));

async function expectPhoneFits(page, label) {
    await test.step(label, async () => {
        await page.goto('/inbox');
        await expect(rows(page)).toHaveCount(12);
        const pill = page.getByTestId('brain-dump');
        if (await pill.count()) {
            await page.evaluate(() => window.scrollTo(0, 200));
            await expectAboveTabs(page, pill);
            await scrollToEnd(page);
            await expectAboveTabs(page, pill, false);
        }
        await scrollToEnd(page);
        await expectAboveTabs(page, rows(page).last(), false);

        await page.evaluate(() => window.scrollTo(0, 0));
        await select(rows(page).first());
        await expectAboveTabs(page, bar(page));
        await expectTappable(page);
        await expectRoom(page);
        await expectAboveBar(page, rows(page).last());

        await page.evaluate(() => window.scrollTo(0, 0));
        const from = await rows(page).first().boundingBox();
        await page.mouse.move(from.x + 60, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(from.x + 120, from.y + from.height, { steps: 5 });
        await expect(bar(page).locator('.bulk-bar__count')).toHaveAttribute('role', 'status');
        await expectAboveTabs(page, bar(page));
        await page.keyboard.press('Escape');
        await page.mouse.up();
    });
}

const safeArea = async (page, bottom) => (await page.context().newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom } });

async function longList(page, path, count = 20) {
    await seedTasks(page, count, () => (path === '/' ? { plan: 'today' } : {}));
    await page.goto(path);
    await expect(rows(page)).toHaveCount(count);
}

const longInbox = (page, count) => longList(page, '/inbox', count);

async function hold(page, locator) {
    const client = await page.context().newCDPSession(page);
    const box = await locator.boundingBox();
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
    await page.waitForTimeout(700);
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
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

    for (const [name, path] of [['Today', '/'], ['the Inbox', '/inbox']]) {
        test(`holding a row at the end of ${name} moves nothing and selects that row only`, async ({ page }) => {
            await longList(page, path);
            const usual = await paddingBottom(page);
            for (const width of [390, 768]) {
                await page.setViewportSize({ width, height: 844 });
                await scrollToEnd(page);
                const held = rows(page).nth(-2);
                const before = await top(held);
                await hold(page, held.locator('.task-row__title'));
                await expect(bar(page)).toBeVisible();
                await expect(held).toHaveClass(/task-row--selected/);
                expect(Math.abs(await top(held) - before), `${width}px`).toBeLessThan(1);
                await expect(page.locator('.task-row--selected')).toHaveCount(1);
                await page.keyboard.press('Escape');
                await expect(page.locator('.bulk-bar')).toHaveCount(0);
                await expect.poll(() => paddingBottom(page)).toBe(usual);
            }
        });
    }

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
        await page.evaluate(() => document.getElementById('main').addEventListener('transitionrun', (event) => {
            if (event.propertyName === 'padding-bottom') window.glided = true;
        }));
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => window.glided);
        await expect.poll(() => scrolled(page)).toBeLessThan(end);
    });

    test('the room follows a bar wrapped by French, the cozy design, ADHD buttons and the width', async ({ page }) => {
        expect((await page.request.put('/api/me/language', { data: { language: 'fr' } })).ok()).toBeTruthy();
        expect((await page.request.put('/api/me/design', { data: { design: 'cozy' } })).ok()).toBeTruthy();
        await adhdOn(page);
        await longList(page, '/all');
        await select(rows(page).first());

        for (const width of [390, 320, 768, 769, 800, 1440, 390]) {
            await page.setViewportSize({ width, height: 844 });
            await expectRoom(page);
            await expectAboveBar(page, rows(page).last());
        }
    });

    test('the selection bar is wholly above a tab bar wrapped by French', async ({ page }) => {
        expect((await page.request.put('/api/me/language', { data: { language: 'fr' } })).ok()).toBeTruthy();
        await longInbox(page, 3);
        await select(rows(page).first());
        await expectAboveTabs(page, bar(page));
    });

    test('the selection bar, the drag pill and the Brain dump pill follow the tab bar in every phone case', async ({ page }) => {
        test.slow();
        await seedTasks(page, 12, () => ({}));
        for (const adhd of [false, true]) {
            if (adhd) await adhdOn(page);
            for (const language of ['en', 'fr']) {
                expect((await page.request.put('/api/me/language', { data: { language } })).ok()).toBeTruthy();
                for (const design of ['classic', 'cozy']) {
                    expect((await page.request.put('/api/me/design', { data: { design } })).ok()).toBeTruthy();
                    for (const width of [320, 390]) {
                        await page.setViewportSize({ width, height: 844 });
                        await expectPhoneFits(page, `ADHD ${adhd} ${language} ${design} ${width}px`);
                    }
                }
            }
        }
        await safeArea(page, 34);
        await expectPhoneFits(page, 'safe area');
    });

    test('messages stay above the tab bar, stacked, with a safe area and after a resize', async ({ page }) => {
        await adhdOn(page);
        expect((await page.request.put('/api/me/language', { data: { language: 'fr' } })).ok()).toBeTruthy();
        const celebration = page.getByRole('dialog', { name: 'Nouveau succès' });
        await page.addLocatorHandler(celebration, () => celebration.getByRole('button', { name: 'Continuer' }).click());
        await longInbox(page, 3);
        for (let done = 0; done < 2; done += 1) await rows(page).nth(done).getByRole('checkbox', { name: /^Terminer/ }).click();
        const messages = page.getByTestId('toast');
        await expect(messages).toHaveCount(2);
        await expect(messages.getByRole('button', { name: 'Annuler' }).first()).toBeVisible();
        await expectAboveTabs(page, page.locator('.toast-host'));
        await page.setViewportSize({ width: 1440, height: 844 });
        await page.setViewportSize({ width: 320, height: 844 });
        await safeArea(page, 34);
        await expectAboveTabs(page, page.locator('.toast-host'));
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
        for (let press = 0; press < 600 && reached.size < 20; press += 1) {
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

test('Tab leaves a row button whose tooltip is showing', async ({ page }) => {
    await longInbox(page, 2);
    const row = rows(page).first();
    await row.locator('.task-row__title').focus();
    await page.keyboard.press('Tab');
    await expect(row.getByRole('button', { name: 'Add to today' })).toBeFocused();
    await expect(page.getByRole('tooltip')).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(row.locator('.plan-menu__trigger')).toBeFocused();
});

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
