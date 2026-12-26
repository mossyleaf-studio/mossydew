import { expect, test } from './support/test.js';
import { freshAccount, seedTask } from './support/adhd.js';
import { adhdOn, main, seedProjects } from './support/scroll.js';
import { row } from './support/session.js';

const column = (page) => page.locator('.shell__main > .page');
const rem = (page) => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
const rect = (locator) => locator.evaluate((element) => {
    const { left, width } = element.getBoundingClientRect();
    return { left, width };
});
const contentBox = (page) => main(page).evaluate((element) => {
    const style = getComputedStyle(element);
    return {
        left: element.getBoundingClientRect().left + element.clientLeft + parseFloat(style.paddingLeft),
        width: element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    };
});

async function expectNoOverflow(page) {
    expect(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await main(page).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
}

async function measure(page, path) {
    await page.goto(path);
    await expect(column(page)).toBeVisible();
    return rect(column(page));
}

async function seedList(page) {
    await freshAccount(page);
    const [project] = await seedProjects(page, 1);
    await seedTask(page, 'Row', { plan: 'today' });
    return project;
}

const expectClose = (actual, expected) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);

test.describe('1440x900', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('the list column is 60rem, or the room the drop zones leave, and left-aligned, ADHD mode off and on', async ({ page }) => {
        const project = await seedList(page);
        const paths = ['/', '/inbox', '/upcoming', `/projects/${project}`, '/done', '/projects'];

        for (const on of [false, true]) {
            if (on) await adhdOn(page);
            for (const path of paths) {
                const { left, width } = await measure(page, path);
                const box = await contentBox(page);
                expectClose(width, Math.min(60 * (await rem(page)), box.width));
                expectClose(left, box.left);
            }
        }
    });
});

test.describe('1920x1080', () => {
    test.use({ viewport: { width: 1920, height: 1080 } });

    test('Today and a project are 60rem with no horizontal overflow, ADHD mode off and on', async ({ page }) => {
        const project = await seedList(page);

        for (const on of [false, true]) {
            if (on) await adhdOn(page);
            for (const path of ['/', `/projects/${project}`]) {
                const { width } = await measure(page, path);
                expectClose(width, 60 * (await rem(page)));
                await expectNoOverflow(page);
            }
        }
    });

    test('a 200-character title without spaces stays inside its row', async ({ page }) => {
        await freshAccount(page);
        const title = 'W'.repeat(200);
        await seedTask(page, title, { plan: 'today' });
        await page.goto('/');

        const target = row(page, title);
        await expect(target).toBeVisible();
        expect(await target.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
        expect(await main(page).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    });

    test('focused blocks keep their caps', async ({ page }) => {
        await freshAccount(page);
        const id = await seedTask(page, 'Sort me');
        const size = await rem(page);

        await page.goto('/settings');
        await expect(page.locator('.settings')).toBeVisible();
        expect((await rect(page.locator('.settings'))).width).toBeLessThanOrEqual(28 * size + 1);

        await adhdOn(page);
        await page.goto(`/focus/${id}`);
        await expect(page.locator('.focus')).toBeVisible();
        expect((await rect(page.locator('.focus'))).width).toBeLessThanOrEqual(36 * size + 1);

        await page.goto('/inbox/sort');
        await expect(page.getByTestId('sort-card')).toBeVisible();
        expect((await rect(page.getByTestId('sort-card'))).width).toBeLessThanOrEqual(40 * size + 1);
    });

    test('a wide page fills the content box', async ({ page }) => {
        await freshAccount(page);
        const { width } = await measure(page, '/matrix');
        expectClose(width, (await contentBox(page)).width);
    });
});

test.describe('1180x820', () => {
    test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true });

    test('iPad landscape: Today fills its column with ADHD mode on', async ({ page }) => {
        await freshAccount(page);
        await seedTask(page, 'Row', { plan: 'today' });
        await adhdOn(page);

        const { width } = await measure(page, '/');
        expectClose(width, (await contentBox(page)).width);
        await expectNoOverflow(page);
    });
});

test.describe('820x1180', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    test('iPad portrait: Today still fills its column with ADHD mode on', async ({ page }) => {
        await freshAccount(page);
        await seedTask(page, 'Row', { plan: 'today' });
        await adhdOn(page);

        const { width } = await measure(page, '/');
        expectClose(width, (await contentBox(page)).width);
    });
});
