import { expect, test } from './support/test.js';
import { row, unique } from './support/session.js';
import { MIN_TOUCH_REM, freshAccount, parisDay, seedCardFirst, touchHeight } from './support/adhd.js';

const VIEWPORTS = [{ width: 820, height: 1180 }, { width: 1180, height: 820 }];
const LOCALES = [
    { language: 'en', brain: 'Brain dump', fresh: 'Fresh start', sort: 'Sort one at a time', select: 'Select' },
    { language: 'fr', brain: 'Vider ma tête', fresh: 'Nouveau départ', sort: 'Trier une par une', select: 'Sélectionner' },
];

async function create(page, title, data = {}, minutes = null) {
    const response = await page.request.post('/api/tasks', { data: { title, plan: 'today', ...data } });
    expect(response.ok()).toBeTruthy();
    const { id } = await response.json();
    if (minutes) expect((await page.request.post(`/api/tasks/${id}/estimate`, { data: { minutes } })).ok()).toBeTruthy();
    return id;
}

async function seedDay(page, estimates, extras = true) {
    await seedCardFirst(page);
    for (const [index, minutes] of estimates.entries()) await create(page, unique(`Day ${index}`), {}, minutes);
    if (extras) {
        for (const index of [1, 2]) await create(page, unique(`Earlier ${index}`), { plan: 'date', planDate: parisDay(-3) });
        await create(page, unique('Loose'), { plan: undefined });
    }
    expect((await page.request.patch('/api/me/settings', { data: { adhdMode: true } })).ok()).toBeTruthy();
}

const overlaps = (control) => control.evaluate((target) => {
    const a = target.getBoundingClientRect();
    return [...document.querySelectorAll('button, a, input, textarea, [role="checkbox"]')]
        .filter((el) => el !== target && !target.contains(el) && el.checkVisibility())
        .filter((el) => {
            const b = el.getBoundingClientRect();
            return b.width && b.height && b.left < a.right && a.left < b.right && b.top < a.bottom && a.top < b.bottom;
        })
        .map((el) => el.textContent.trim() || el.getAttribute('aria-label'));
});

for (const viewport of VIEWPORTS) {
    test.describe(`${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true });

        for (const { language, brain, fresh, sort, select } of LOCALES) {
            test(`Brain dump sits in the header and covers nothing (${language})`, async ({ page }) => {
                await freshAccount(page);
                await seedDay(page, [120, 60, 60, 60, 30]);
                expect((await page.request.patch('/api/me/settings', { data: { language } })).ok()).toBeTruthy();

                for (const path of ['/', '/inbox']) {
                    await page.goto(path);
                    const control = page.locator('.page-header').getByRole('button', { name: brain });
                    await expect(control).toBeVisible();
                    expect(await overlaps(control)).toEqual([]);
                    await expect(page.getByTestId('brain-dump')).toBeHidden();
                    expect(await touchHeight(page, control)).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
                    const toggle = page.locator('.page-header').getByRole('button', { name: select, exact: true });
                    await expect(toggle).toBeVisible();
                    expect(await overlaps(toggle)).toEqual([]);
                    await expect(page.locator('.page-header__actions').getByRole('button').last()).toContainText(brain);
                    if (path === '/') await page.getByRole('button', { name: fresh }).click({ trial: true });
                    else await expect(page.getByRole('button', { name: sort })).toBeVisible();
                }
            });
        }
    });
}

test.describe('820x1180 sheet', () => {
    test.use({ viewport: VIEWPORTS[0], hasTouch: true });

    test('the header Brain dump opens the sheet and gets focus back', async ({ page }) => {
        await freshAccount(page);
        await seedDay(page, [30]);
        await page.goto('/');

        const control = page.locator('.page-header').getByRole('button', { name: 'Brain dump' });
        await control.click();
        const dialog = page.getByRole('dialog', { name: 'Brain dump' });
        await expect(dialog.getByRole('textbox', { name: 'Your thoughts' })).toBeFocused();
        await dialog.getByRole('textbox', { name: 'Your thoughts' }).fill('One\nTwo');
        await dialog.getByRole('button', { name: 'Save 2 thoughts' }).click();
        await expect(dialog).toContainText('2 thoughts saved to the inbox.');
        await dialog.getByRole('button', { name: 'Later' }).click();
        await expect(dialog).toBeHidden();
        await expect(control).toBeFocused();
    });
});

test.describe('1180x820 landscape', () => {
    test.use({ viewport: VIEWPORTS[1], hasTouch: true });

    test('three calm rows are above the fold on an over-budget day', async ({ page }) => {
        await freshAccount(page);
        await seedDay(page, [120, 60, 60, 60, 30, 15], false);
        await page.goto('/');

        await expect(page.getByRole('button', { name: 'Move something?' })).toBeVisible();
        const rows = page.locator('.shell__main .task-row');
        await expect(rows.nth(2)).toBeVisible();
        for (const index of [0, 1, 2]) {
            const box = await rows.nth(index).boundingBox();
            expect(box.y + box.height).toBeLessThanOrEqual(820);
        }
    });
});
