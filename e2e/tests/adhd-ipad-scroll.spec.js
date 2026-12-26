import { expect, test } from './support/test.js';
import { freshAccount, parisDay } from './support/adhd.js';
import { adhdOn, expectMainScrollsAlone, expectRailScrollsAlone, main, rail, scrollTop, seedProjects, seedTasks } from './support/scroll.js';

const VIEWPORTS = [{ width: 820, height: 1180 }, { width: 1180, height: 820 }];
const earlier = () => ({ plan: 'date', planDate: parisDay(-3) });

async function swipeUp(page, locator) {
    const box = await locator.boundingBox();
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height * 0.8);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let step = 1; step <= 20; step++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - step * 40 }] });
        await page.waitForTimeout(16);
    }
    await page.waitForTimeout(200);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    let last = -1;
    await expect.poll(async () => {
        const now = await scrollTop(locator);
        const settled = now === last;
        last = now;
        return settled;
    }).toBe(true);
}

for (const viewport of VIEWPORTS) {
    test.describe(`${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true });

        test('the rail and the page scroll on their own with the earlier section open', async ({ page }) => {
            await freshAccount(page);
            await seedProjects(page);
            await seedTasks(page, 25, earlier);
            await adhdOn(page);
            await page.goto('/');

            const toggle = page.getByRole('button', { name: 'Waiting from earlier days, 25' });
            await toggle.tap();
            await page.getByRole('button', { name: 'Fresh start' }).tap();
            await expect(page.getByRole('dialog')).toBeVisible();
            await page.keyboard.press('Escape');
            await expect(page.getByRole('dialog')).toBeHidden();
            await toggle.tap();
            await toggle.tap();
            await expect(toggle).toHaveAttribute('aria-expanded', 'true');

            expect(await page.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight)).toBe(true);
            await expectRailScrollsAlone(page);

            await rail(page).evaluate((element) => element.scrollTo(0, 0));
            await swipeUp(page, rail(page));
            await expect(rail(page).locator('.nav-menu__link--project').last()).toBeInViewport();
            expect(await scrollTop(main(page))).toBe(0);

            await expectMainScrollsAlone(page);

            await rail(page).evaluate((element) => element.scrollTo(0, 40));
            const kept = await scrollTop(rail(page));
            await rail(page).getByRole('link', { name: 'Inbox', exact: true }).tap();
            await expect(page).toHaveURL('/inbox');
            await expect.poll(() => scrollTop(main(page))).toBe(0);
            expect(await scrollTop(rail(page))).toBe(kept);
        });

        test('with ADHD mode off the rail and the page still scroll on their own', async ({ page }) => {
            await freshAccount(page);
            await seedProjects(page);
            await seedTasks(page, 25, earlier);
            await page.goto('/');

            await expect(page.getByRole('heading', { name: /Planned for earlier days/ })).toBeVisible();
            await expectRailScrollsAlone(page);
            await expectMainScrollsAlone(page);
        });

        test('the rail scrolls on its own on Inbox, Upcoming and a long project', async ({ page }) => {
            test.setTimeout(90000);
            await freshAccount(page);
            const [first] = await seedProjects(page);
            await seedTasks(page, 30, () => ({ plan: undefined }));
            await seedTasks(page, 30, (index) => ({ plan: 'date', planDate: parisDay(1 + (index % 3)) }));
            await seedTasks(page, 30, () => ({ plan: undefined, projectId: first }));
            await adhdOn(page);

            for (const path of ['/inbox', '/upcoming', `/projects/${first}`]) {
                await page.goto(path);
                await expect(page.locator('.shell__main .task-row').first()).toBeVisible();
                await expectRailScrollsAlone(page);
            }
        });
    });
}

test.describe('desktop keyboard', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('the skip link focuses the main column and Page Down scrolls it', async ({ page }) => {
        await freshAccount(page);
        await seedTasks(page, 30, () => ({ plan: 'today' }));
        await page.goto('/');
        await expect(page.locator('.shell__main .task-row')).toHaveCount(30);

        await page.getByRole('link', { name: 'Skip to content' }).focus();
        await page.keyboard.press('Enter');
        await expect(main(page)).toBeFocused();
        await page.keyboard.press('PageDown');
        await expect.poll(() => scrollTop(main(page))).toBeGreaterThan(0);
    });
});
