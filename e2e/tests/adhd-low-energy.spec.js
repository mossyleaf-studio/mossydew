import { expect, test } from './support/test.js';
import { unique } from './support/session.js';
import { MIN_TOUCH_REM, freshAccount, switchAdhdOn, touchHeight } from './support/adhd.js';

async function todayTask(page, title, data = {}, minutes = null) {
    const created = await page.request.post('/api/tasks', { data: { title, plan: 'today', ...data } });
    expect(created.ok()).toBeTruthy();
    const { id } = await created.json();
    if (minutes) expect((await page.request.post(`/api/tasks/${id}/estimate`, { data: { minutes } })).ok()).toBeTruthy();
    return id;
}

const chip = (page) => page.getByRole('button', { name: 'Low energy today' });
const card = (page) => page.getByRole('region', { name: 'Next up' });
const line = (page) => page.getByText('Low-energy day: small steps count.');
const lowEnergyNote = (page) => page.getByText('A lot for a low-energy day.');
const fullDayNote = (page) => page.getByText('A full day.');

test.describe('Low-energy day', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    test('small things come first and the day stays low energy after a reload', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const water = unique('Water the ferns');
        const seed = unique('Sow the seeds');
        await todayTask(page, water, { quadrant: 'do_first' }, 60);
        await todayTask(page, seed, {}, 5);
        await page.goto('/');

        await expect(card(page)).toContainText(water);
        await expect(chip(page)).toHaveAttribute('aria-pressed', 'false');
        await expect(line(page)).toBeHidden();

        const saved = page.waitForResponse((response) => response.url().endsWith('/api/me/low-energy'));
        await chip(page).click();
        await saved;
        await expect(chip(page)).toHaveAttribute('aria-pressed', 'true');
        await expect(line(page)).toBeVisible();
        await expect(card(page)).toContainText(seed);
        await expect(card(page)).toContainText('Small, about 5 min');

        await page.reload();
        await expect(chip(page)).toHaveAttribute('aria-pressed', 'true');
        await expect(card(page)).toContainText(seed);

        await chip(page).click();
        await expect(chip(page)).toHaveAttribute('aria-pressed', 'false');
        await expect(card(page)).toContainText(water);
        await expect(line(page)).toBeHidden();
    });

    test('the day budget is halved', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        await todayTask(page, unique('Big one'), {}, 120);
        await todayTask(page, unique('Medium one'), {}, 60);
        await page.goto('/');

        await expect(page.locator('.day-budget__total')).toHaveText('About 3 h planned.');
        await expect(lowEnergyNote(page)).toBeHidden();
        await expect(fullDayNote(page)).toBeHidden();

        await chip(page).click();
        await expect(lowEnergyNote(page)).toBeVisible();
        await expect(fullDayNote(page)).toBeHidden();
        await expect(page.locator('.day-budget__total')).toHaveText('About 3 h planned. A lot for a low-energy day.');
        await expect(page.getByRole('button', { name: 'Move something?' })).toHaveAttribute('aria-expanded', 'false');
    });

    test('the chip is touch-sized and toggles with Space', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        await todayTask(page, unique('Only task'));
        await page.goto('/');

        expect(await touchHeight(page, chip(page))).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
        await chip(page).focus();
        await page.keyboard.press('Space');
        await expect(chip(page)).toHaveAttribute('aria-pressed', 'true');
        await expect(chip(page)).toBeFocused();
    });

    test('with ADHD mode off there is no chip and no line', async ({ page }) => {
        await freshAccount(page);
        expect((await page.request.put('/api/me/low-energy', { data: { on: true } })).ok()).toBeTruthy();
        await todayTask(page, unique('Plain task'));
        await page.goto('/');
        await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();

        await expect(chip(page)).toHaveCount(0);
        await expect(line(page)).toHaveCount(0);
    });
});
