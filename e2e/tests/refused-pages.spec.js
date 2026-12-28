import { expect, test } from './support/test.js';
import { signInFast, unique } from './support/session.js';

test.beforeEach(async ({ page }) => {
    const account = unique('riccia').replace(' ', '-');
    await signInFast(page, account, { email: `${account}@mossyleaf.test`, name: 'Moss' });
});

const refusal = (page) => page.locator('.shell__main .empty-state');
const previous = (page) => page.getByRole('button', { name: 'Previous week' });
const next = (page) => page.getByRole('button', { name: 'Next week' });
const thisWeek = (page) => page.getByRole('button', { name: 'This week' });
const days = (page) => page.locator('.upcoming__day');

for (const [from, reason] of [
    ['abc', '“abc” is not a valid date.'],
    ['2026-02-30', '“2026-02-30” is not a valid date.'],
    ['%00', 'is not a valid date.'],
    ['2026-01-05%26x', '“2026-01-05&x” is not a valid date.'],
    ['1999-12-31', '“1999-12-31” is out of range: pick a day from 2000-01-01 to 2099-12-31.'],
    ['2100-01-01', '“2100-01-01” is out of range: pick a day from 2000-01-01 to 2099-12-31.'],
]) {
    test(`a week from ${from} says why it cannot be shown`, async ({ page }) => {
        await page.goto(`/upcoming?from=${from}`);

        await expect(page.getByRole('heading', { level: 1, name: 'Upcoming' })).toBeVisible();
        await expect(refusal(page)).toContainText('Week not available');
        await expect(refusal(page)).toContainText(reason);
        await expect(previous(page)).toBeDisabled();
        await expect(next(page)).toBeDisabled();
        await expect(days(page)).toHaveCount(0);
        await expect(thisWeek(page)).toHaveCount(1);

        await thisWeek(page).click();
        await expect(page).toHaveURL(/\/upcoming$/);
        await expect(days(page)).toHaveCount(7);
        await expect(refusal(page)).toHaveCount(0);
    });
}

test('the refused week is left with the keyboard or the section tab', async ({ page }) => {
    await page.goto('/upcoming?from=abc');
    await expect(refusal(page)).toBeVisible();
    for (let tab = 0; tab < 40 && !(await thisWeek(page).evaluate((button) => button === document.activeElement)); tab += 1) {
        await page.keyboard.press('Tab');
    }
    await page.keyboard.press('Enter');
    await expect(days(page)).toHaveCount(7);
    await expect(refusal(page)).toHaveCount(0);

    await page.goto('/upcoming?from=abc');
    await expect(refusal(page)).toBeVisible();
    await page.getByRole('navigation', { name: 'Task views' }).getByRole('link', { name: 'Upcoming', exact: true }).click();
    await expect(page).toHaveURL(/\/upcoming$/);
    await expect(days(page)).toHaveCount(7);
    await expect(refusal(page)).toHaveCount(0);
});

for (const [from, blocked] of [['2000-01-01', previous], ['2000-01-07', previous], ['2099-12-25', next], ['2099-12-31', next]]) {
    test(`the arrow stops at the limit from ${from}`, async ({ page }) => {
        await page.goto(`/upcoming?from=${from}`);
        await expect(days(page)).toHaveCount(7);
        const arrow = blocked(page);

        await expect(arrow).toBeDisabled();
        await arrow.click({ force: true });
        await arrow.focus();
        await arrow.press('Enter');
        await expect(arrow).toBeFocused();
        await expect(page).toHaveURL(new RegExp(`from=${from}$`));
        await expect(refusal(page)).toHaveCount(0);
    });
}

for (const [from, arrow, target] of [['2000-01-08', previous, '2000-01-01'], ['2099-12-24', next, '2099-12-31']]) {
    test(`the arrow still moves from ${from}`, async ({ page }) => {
        await page.goto(`/upcoming?from=${from}`);

        await arrow(page).click();
        await expect(page).toHaveURL(new RegExp(`from=${target}$`));
        await expect(arrow(page)).toBeDisabled();
        await expect(days(page)).toHaveCount(7);
    });
}

test('a refusal that arrives late does not replace the week moved to', async ({ page }) => {
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route('**/api/tasks/upcoming?from=abc', async (route) => {
        await held;
        await route.continue();
    });
    await page.goto('/upcoming?from=abc');

    await thisWeek(page).click();
    await expect(days(page)).toHaveCount(7);
    const refused = page.waitForResponse((response) => response.url().endsWith('from=abc'));
    release();
    await (await refused).finished();

    await expect(days(page)).toHaveCount(7);
    await expect(refusal(page)).toHaveCount(0);
});

test('a week that fails for another reason is not called unavailable', async ({ page }) => {
    await page.route('**/api/tasks/upcoming?from=*', (route) => route.fulfill({ status: 500, json: {} }));
    const failed = page.waitForResponse((response) => response.status() === 500);
    await page.goto('/upcoming?from=2030-01-07');
    await (await failed).finished();

    await expect(thisWeek(page)).toBeVisible();
    await expect(refusal(page)).toContainText('This week could not be loaded');
    await expect(refusal(page)).not.toContainText('Week not available');
});

test('the refusal is in French and wraps on a narrow screen', async ({ page }) => {
    await page.context().addCookies([{ name: 'locale', value: 'fr', url: page.url() }]);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(`/upcoming?from=${'x'.repeat(120)}`);

    await expect(refusal(page)).toContainText('Semaine indisponible');
    await expect(refusal(page)).toContainText('n’est pas une date valide.');
    await expect(page.getByRole('button', { name: 'Cette semaine' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    expect(await refusal(page).evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
});

for (const id of ['01ARZ3NDEKTSV4RRFFQ69G5FAV', 'abc', 'a%3Fb', 'a%2Fb']) {
    test(`the address of no project (${id}) says so`, async ({ page }) => {
        await page.goto(`/projects/${id}`);

        await expect(refusal(page)).toContainText('Project not found');
        await expect(page.locator('.toast')).toHaveCount(0);
        await refusal(page).getByRole('button', { name: 'All projects' }).click();
        await expect(page).toHaveURL(/\/projects$/);
    });
}

test('the project of someone else says the same, in French too', async ({ page }) => {
    const created = await page.request.post('/api/projects', { data: { name: 'Private', color: 'moss' } });
    const { id } = await created.json();
    const account = unique('other').replace(' ', '-');
    await signInFast(page, account, { email: `${account}@mossyleaf.test`, name: 'Other' });
    await page.context().addCookies([{ name: 'locale', value: 'fr', url: page.url() }]);
    await page.goto(`/projects/${id}`);

    await expect(refusal(page)).toContainText('Projet introuvable');
    await expect(refusal(page).getByRole('button', { name: 'Tous les projets' })).toBeVisible();
});

test('a deleted project goes to Today, and its address then says it is gone', async ({ page }) => {
    const created = await page.request.post('/api/projects', { data: { name: 'Shed', color: 'moss' } });
    const { id } = await created.json();
    await page.goto(`/projects/${id}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Shed' })).toBeVisible();

    await page.getByRole('button', { name: 'Delete project' }).click();
    await page.getByRole('alertdialog').getByRole('button').last().click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.toast')).toContainText('“Shed” deleted.');
    await expect(refusal(page).filter({ hasText: 'Project not found' })).toHaveCount(0);

    await page.goBack();
    await expect(refusal(page)).toContainText('Project not found');
});

test('a project deleted elsewhere while its page is open says it is gone', async ({ page }) => {
    const created = await page.request.post('/api/projects', { data: { name: 'Pond', color: 'moss' } });
    const { id } = await created.json();
    await page.goto(`/projects/${id}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Pond' })).toBeVisible();

    expect((await page.request.delete(`/api/projects/${id}`)).ok()).toBeTruthy();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));

    await expect(refusal(page)).toContainText('Project not found');
});

test('a project that fails to load for another reason is not available, with its error', async ({ page }) => {
    await page.route('**/api/projects/*/tasks', (route) => route.fulfill({ status: 500, json: { detail: 'The database sleeps.' } }));
    await page.goto('/projects/01ARZ3NDEKTSV4RRFFQ69G5FAV');

    await expect(refusal(page)).toContainText('Project not available');
    await expect(refusal(page)).toContainText('The database sleeps.');
    await expect(page.locator('.toast')).toHaveCount(0);
    await expect(refusal(page)).not.toContainText('Project not found');
});
