import { expect, test } from './support/test.js';
import { freshAccount, MIN_TOUCH_REM, seedTask, touchHeight } from './support/adhd.js';
import { splitWords } from './support/measure.js';
import { PAGES } from './support/pages.js';
import { choose, LOOKS, open, resize } from './support/rows.js';

const main = (page) => page.locator('.shell__main');
const actions = (page) => main(page).locator('.page-header__actions button:visible, .page-header__actions a:visible');
const deleteButton = (page) => actions(page).filter({ hasText: 'Delete project' });
const editButton = (page) => actions(page).filter({ hasText: 'Edit project' });
const ARROWS = ['Previous week', 'Next week'];

async function project(page, name, titles = ['Water']) {
    const response = await page.request.post('/api/projects', { data: { name, color: 'moss' } });
    expect(response.ok()).toBeTruthy();
    const { id } = await response.json();
    for (const title of titles) await seedTask(page, title, { projectId: id });
    return `/projects/${id}`;
}

test.beforeEach(async ({ page }) => {
    await freshAccount(page);
});

for (const [language, select, remove, edit] of [
    ['en', 'Select', 'Delete project', 'Edit project'],
    ['fr', 'Sélectionner', 'Supprimer le projet', 'Modifier le projet'],
]) {
    test(`the project actions are named and in order, ${language}`, async ({ page }) => {
        const busy = await project(page, 'Shed');
        const quiet = await project(page, 'Pond', []);
        await choose(page, { language });
        for (const width of [1280, 390]) {
            await page.setViewportSize({ width, height: 800 });
            await open(page, busy);
            await expect(actions(page)).toHaveText([select, remove, edit], { useInnerText: true });
            const [header, last] = await Promise.all([main(page).locator('.page-header').boundingBox(), actions(page).last().boundingBox()]);
            expect(last.x + last.width).toBeCloseTo(header.x + header.width, 0);
            await open(page, quiet);
            await expect(actions(page)).toHaveText([remove, edit], { useInnerText: true });
        }
    });
}

for (const [language, design] of LOOKS) {
    test(`delete is set apart red text and edit a secondary button, ${language} ${design}`, async ({ page }) => {
        const path = await project(page, 'Shed', []);
        await choose(page, { language, design });
        await open(page, path);
        const [remove, edit] = [actions(page).first(), actions(page).last()];
        await expect(remove).toHaveCSS('box-shadow', 'none');
        await expect(remove).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await expect(remove).toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
        const danger = await page.evaluate(() => {
            const probe = document.body.appendChild(document.createElement('i'));
            probe.style.color = 'var(--color-danger)';
            const { color } = getComputedStyle(probe);
            probe.remove();
            return color;
        });
        await expect(remove).toHaveCSS('color', danger);
        await expect(edit).toHaveClass(/button--secondary/);
        for (const button of [remove, edit]) await expect(button.locator('svg[aria-hidden="true"]')).toHaveCount(1);
        const [left, right] = await Promise.all([remove.boundingBox(), edit.boundingBox()]);
        expect(left.y).toBe(right.y);
        expect(right.x - left.x - left.width).toBeGreaterThan(8);
    });
}

test('the project actions work with the keyboard and give the focus back', async ({ page }) => {
    await open(page, await project(page, 'Shed'));
    const remove = page.getByRole('button', { name: 'Delete project', exact: true });
    const edit = page.getByRole('button', { name: 'Edit project', exact: true });
    const confirmation = page.getByRole('alertdialog');
    const editor = page.getByRole('dialog', { name: 'Edit project' });

    await main(page).locator('.select-toggle').focus();
    await page.keyboard.press('Tab');
    await expect(remove).toBeFocused();
    await expect(remove).not.toHaveCSS('outline-style', 'none');
    await page.keyboard.press('Enter');
    await expect(confirmation).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(confirmation).toHaveCount(0);
    await expect(remove).toBeFocused();
    await page.keyboard.press('Space');
    await confirmation.getByRole('button', { name: 'Cancel' }).click();
    await expect(remove).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(edit).toBeFocused();
    await expect(edit).not.toHaveCSS('outline-style', 'none');
    for (const key of ['Enter', 'Space']) {
        await page.keyboard.press(key);
        await expect(editor).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(editor).toHaveCount(0);
        await expect(edit).toBeFocused();
    }
    await expect(page.getByRole('heading', { level: 1, name: 'Shed' })).toBeVisible();
});

test('a refused deletion stays on the project with the reason', async ({ page }) => {
    const path = await project(page, 'Shed', []);
    await open(page, path);
    await page.route('**/api/projects/*', (route) => (route.request().method() === 'DELETE' ? route.fulfill({ status: 422, json: { detail: 'Not this one.' } }) : route.continue()));
    await deleteButton(page).click();
    await page.getByRole('alertdialog').getByRole('button').last().click();
    await expect(page.locator('.toast')).toContainText('Not this one.');
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(editButton(page)).toBeVisible();
});

test('every page header names its actions, keeps one primary button last and is finger sized', async ({ page }) => {
    test.slow();
    const path = await project(page, 'Shed');
    await seedTask(page, 'Sort me');
    await seedTask(page, 'Today', { plan: 'today' });
    const found = [];
    for (const [width, size] of [[1280, '32px'], [390, '25.6px']]) {
        await page.setViewportSize({ width, height: 800 });
        for (const where of [...PAGES, '/upcoming?from=2030-01-07', path]) {
            await open(page, where);
            await expect(main(page).locator('h1')).toHaveCSS('font-size', size);
            const buttons = await actions(page).all();
            for (const [index, button] of buttons.entries()) {
                const text = (await button.innerText()).trim();
                const name = text || await button.getAttribute('aria-label');
                const say = (fault) => found.push(`${where} at ${width}px: “${name}” ${fault}`);
                if (!text && !ARROWS.includes(name)) say('has no visible text');
                if (/button--primary/.test(await button.getAttribute('class')) && index !== buttons.length - 1) say('is primary and not last');
                if (width === 390 && text && await touchHeight(page, button) < MIN_TOUCH_REM - 0.01) say('is too low for a finger');
            }
        }
    }
    expect(found).toEqual([]);
});

for (const language of ['en', 'fr']) {
    test(`“This week” does not move the week, ${language}`, async ({ page }) => {
        test.slow();
        await choose(page, { language });
        const week = main(page).locator('.upcoming');
        const found = [];
        await open(page, '/upcoming');
        for (const width of [320, 360, 390, 750, 768, 800, 900, 960, 1024, 1100, 1180, 1280, 1366, 1440]) {
            await resize(page, width);
            const before = (await week.boundingBox()).y;
            await main(page).locator('.page-header__actions button').last().click();
            await expect(actions(page)).toHaveCount(3);
            const after = (await week.boundingBox()).y;
            if (after !== before) found.push(`${width}px: ${after - before}px`);
            await actions(page).nth(1).click();
            await expect(actions(page)).toHaveCount(2);
        }
        expect(found).toEqual([]);
    });
}

for (const [language, design] of LOOKS) {
    test(`the actions of a long project name wrap on a narrow phone, ${language} ${design}`, async ({ page }) => {
        const path = await project(page, 'Sphagnum'.padEnd(60, 'magellanicum'));
        await choose(page, { language, design });
        await open(page, path);
        for (const width of [320, 360, 390]) {
            await resize(page, width);
            expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
            expect(await actions(page).evaluateAll(splitWords)).toEqual([]);
            const title = await main(page).locator('h1').boundingBox();
            for (const button of await actions(page).all()) {
                const box = await button.boundingBox();
                expect(box.y).toBeGreaterThanOrEqual(title.y + title.height);
                expect(box.x).toBeGreaterThanOrEqual(0);
                expect(box.x + box.width).toBeLessThanOrEqual(width);
                expect(await button.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0);
                expect(await touchHeight(page, button)).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
            }
        }
    });
}
