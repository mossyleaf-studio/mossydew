import { expect, test } from '@playwright/test';
import { parisDay } from './support/adhd.js';
import { row, signInWithAccount, unique } from './support/session.js';

async function freshAccount(page, adhd = true) {
    const account = unique('next').replace(' ', '-');
    await page.goto('/login');
    await signInWithAccount(page, account, { email: `${account}@mossyleaf.test`, name: 'Ada' });
    await page.waitForURL('/');
    if (!adhd) return;
    await page.goto('/settings');
    const saved = page.waitForResponse((response) => response.url().endsWith('/api/me/adhd-mode'));
    await page.getByRole('switch', { name: 'ADHD mode' }).click();
    await saved;
    await page.goto('/');
}

async function seed(page, title, data = {}) {
    const created = await page.request.post('/api/tasks', { data: { title, plan: 'today', ...data } });
    expect(created.ok()).toBeTruthy();
    return (await created.json()).id;
}

async function todayDate(page) {
    return (await (await page.request.get('/api/tasks/today')).json()).date;
}

async function dismissCelebration(page) {
    const celebration = page.getByRole('dialog', { name: 'New achievement' });
    await expect(celebration).toBeVisible();
    await celebration.getByRole('button', { name: 'Continue' }).click();
    await expect(celebration).toBeHidden();
}

const MIN_TOUCH_REM = 2.75;
const touchHeight = async (page, locator) => {
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    return (await locator.evaluate((element) => element.offsetHeight)) / rem;
};
const card = (page) => page.getByRole('region', { name: 'Next up' });

test.describe('Next up', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    for (const [language, prefix] of [['en', 'Was due yesterday, '], ['fr', 'C’était pour hier, ']]) {
        test(`a past deadline reads the same on the card and on its row (${language})`, async ({ page }) => {
            await freshAccount(page);
            const late = unique('Late vet');
            await seed(page, late, { dueOn: parisDay(-1) });
            expect((await page.request.put('/api/me/language', { data: { language } })).ok()).toBeTruthy();
            await page.goto('/');
            await expect(page.locator('.next-up')).toContainText(late);
            const reason = page.locator('.next-up').locator('.next-up__reason');
            await expect(reason).toHaveText(new RegExp(`^${prefix}`));
            const words = (await reason.textContent()).trim();
            await page.goto('/all');
            await expect(row(page, late).locator('.task-row__due')).toHaveText(words);
        });
    }

    test('French: the card and the Focus screen say Échéance', async ({ page }) => {
        await freshAccount(page);
        const title = unique('Loyer');
        const id = await seed(page, title, { dueOn: await todayDate(page) });
        expect((await page.request.put('/api/me/language', { data: { language: 'fr' } })).ok()).toBeTruthy();
        await page.goto('/');
        await expect(page.locator('.next-up')).toContainText('Échéance aujourd’hui');
        await expect(page.locator('.next-up')).not.toContainText('À rendre');
        await page.goto(`/focus/${id}`);
        await expect(page.locator('.focus__due')).toHaveText('Échéance aujourd’hui');
    });

    test('the card shows the due task with its reason and Swap cycles through the suggestions', async ({ page }) => {
        await freshAccount(page);
        const [water, due, plant] = [unique('Water the ferns'), unique('Pay the rent'), unique('Plan the beds')];
        const today = await todayDate(page);
        await seed(page, water, { quadrant: 'do_first' });
        await seed(page, due, { dueOn: today, quadrant: 'eliminate' });
        await seed(page, plant, { quadrant: 'schedule' });
        await page.reload();

        await expect(card(page)).toContainText(due);
        await expect(card(page)).toContainText('Due today');
        await expect(row(page, due)).toHaveCount(0);
        for (const name of ['Start', 'Done', 'Show another task']) {
            expect(await touchHeight(page, card(page).getByRole('button', { name }))).toBeGreaterThanOrEqual(MIN_TOUCH_REM);
        }

        await card(page).getByRole('button', { name: 'Show another task' }).click();
        await expect(card(page)).toContainText(water);
        await expect(card(page)).toContainText('Important and urgent');
        await expect(row(page, water)).toHaveCount(0);
        await expect(row(page, due)).toBeVisible();

        await card(page).getByRole('button', { name: 'Show another task' }).click();
        await expect(card(page)).toContainText(plant);
        await expect(card(page)).toContainText('Important, not urgent yet');

        await card(page).getByRole('button', { name: 'Show another task' }).click();
        await expect(card(page)).toContainText(due);
    });

    test('a refresh keeps the shown task while it is still suggested', async ({ page }) => {
        await freshAccount(page);
        const [plant, water] = [unique('Plan the beds'), unique('Water the ferns')];
        await seed(page, plant, { quadrant: 'schedule' });
        await page.reload();
        await expect(card(page)).toContainText(plant);

        await seed(page, water, { quadrant: 'do_first' });
        const refreshed = page.waitForResponse((response) => response.url().endsWith('/api/tasks/today'));
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await refreshed;

        await expect(row(page, water)).toBeVisible();
        await expect(card(page)).toContainText(plant);
    });

    test('Start opens the Focus screen of the card task', async ({ page }) => {
        await freshAccount(page);
        const due = unique('Pay the rent');
        const id = await seed(page, due, { dueOn: await todayDate(page) });
        await page.reload();

        await card(page).getByRole('button', { name: 'Start' }).click();

        await expect(page).toHaveURL(`/focus/${id}`);
    });

    test('Done completes the card task and the card moves on', async ({ page }) => {
        await freshAccount(page);
        const [due, water] = [unique('Pay the rent'), unique('Water the ferns')];
        await seed(page, due, { dueOn: await todayDate(page), quadrant: 'eliminate' });
        await seed(page, water, { quadrant: 'do_first' });
        await page.reload();

        await card(page).getByRole('button', { name: 'Done' }).click();
        await dismissCelebration(page);

        await expect(page.getByText('1 done today', { exact: true })).toBeVisible();
        await expect(card(page)).toContainText(water);
        await expect(page.locator('.page-section', { hasText: 'Done today' })).toContainText(due);
    });

    test('the calm list folds the rest but never a due task', async ({ page }) => {
        await freshAccount(page);
        const today = await todayDate(page);
        const dues = [unique('Due one'), unique('Due two')];
        const plants = ['A', 'B', 'C', 'D', 'E'].map((letter) => unique(`Plant ${letter}`));
        for (const title of dues) await seed(page, title, { dueOn: today, quadrant: 'eliminate' });
        for (const title of plants) await seed(page, title, { quadrant: 'schedule' });
        await page.reload();

        await expect(card(page)).toContainText(dues[0]);
        await expect(row(page, dues[1])).toBeVisible();
        for (const title of plants.slice(0, 3)) await expect(row(page, title)).toBeVisible();
        for (const title of plants.slice(3)) await expect(row(page, title)).toHaveCount(0);

        const more = page.getByRole('button', { name: 'Everything else today (2)' });
        await expect(more).toHaveAttribute('aria-expanded', 'false');
        expect(await touchHeight(page, more)).toBeGreaterThanOrEqual(MIN_TOUCH_REM);
        await more.click();
        for (const title of plants.slice(3)) await expect(row(page, title)).toBeVisible();
    });

    test('an empty Today offers the inbox', async ({ page }) => {
        await freshAccount(page);

        await expect(page.getByText('Nothing planned today')).toBeVisible();
        await expect(card(page)).toHaveCount(0);
        await page.getByRole('button', { name: 'Open the inbox' }).click();

        await expect(page).toHaveURL('/inbox');
    });

    test('with ADHD mode off Today is unchanged', async ({ page }) => {
        await freshAccount(page, false);
        for (const title of ['One', 'Two', 'Three', 'Four'].map(unique)) await seed(page, title);
        await page.reload();

        await expect(page.getByText('4 tasks left')).toBeVisible();
        await expect(card(page)).toHaveCount(0);
        await expect(page.getByRole('button', { name: /Everything else today/ })).toHaveCount(0);
    });
});
