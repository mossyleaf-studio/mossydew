import { expect, test } from './support/test.js';
import { freshAccount, seedTask } from './support/adhd.js';
import { row, unique } from './support/session.js';
import { seedProjects } from './support/scroll.js';

test.use({ browserName: 'firefox', viewport: { width: 320, height: 568 } });

test('Firefox shows the whole item reached by keyboard in a menu taller than the screen', async ({ page }) => {
    test.slow();
    await freshAccount(page);
    await seedProjects(page, 30);
    const task = unique('Sort');
    await seedTask(page, task);
    await page.goto('/inbox');
    await row(page, task).focus();
    await page.keyboard.press('x');
    await page.getByRole('toolbar').getByRole('button', { name: 'Move' }).press('Enter');
    const menu = page.getByRole('menu');
    const count = await menu.getByRole('menuitem').count();
    for (const [first, step] of [['Home', 'ArrowDown'], ['End', 'ArrowUp']]) {
        await page.keyboard.press(first);
        for (let press = 0; press < count; press++) {
            await expect(menu.locator(':focus')).toBeInViewport({ ratio: 1 });
            await page.keyboard.press(step);
        }
    }
});
