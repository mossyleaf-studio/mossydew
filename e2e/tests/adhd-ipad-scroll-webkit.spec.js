import { expect, test } from './support/test.js';
import { freshAccount, parisDay } from './support/adhd.js';
import { adhdOn, expectMainScrollsAlone, expectRailScrollsAlone, seedProjects, seedTasks } from './support/scroll.js';

const VIEWPORTS = [{ width: 820, height: 1180 }, { width: 1180, height: 820 }];

test.use({ browserName: 'webkit' });

for (const viewport of VIEWPORTS) {
    test.describe(`WebKit ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true });

        test('the rail and the page scroll on their own with the earlier section open', async ({ page }) => {
            await freshAccount(page);
            await seedProjects(page);
            await seedTasks(page, 25, () => ({ plan: 'date', planDate: parisDay(-3) }));
            await adhdOn(page);
            await page.goto('/');

            await page.getByRole('button', { name: 'Waiting from earlier days, 25' }).tap();
            expect(await page.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight)).toBe(true);
            await expectRailScrollsAlone(page);
            await expectMainScrollsAlone(page);
        });
    });
}
