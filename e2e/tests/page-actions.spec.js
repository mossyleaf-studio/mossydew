import { expect, test } from './support/test.js';
import { freshAccount, MIN_TOUCH_REM, seedStep, seedTask, touchHeight } from './support/adhd.js';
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
    for (const name of ['Cancel', 'Delete project']) {
        const answer = confirmation.getByRole('button', { name });
        await expect(answer).toBeFocused();
        await expect(answer).not.toHaveCSS('outline-style', 'none');
        await page.keyboard.press('Tab');
    }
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

for (const [name, titles, message] of [
    ['Pond', [], '“Pond” deleted.'],
    ['Shed', ['Water'], '“Shed” deleted. Its tasks moved to the inbox.'],
]) {
    test(`deleting ${name} speaks of its tasks only when some moved`, async ({ page }) => {
        await open(page, await project(page, name, titles));
        await deleteButton(page).click();
        await page.getByRole('alertdialog').getByRole('button').last().click();
        await expect(page.getByTestId('toast').getByText(message, { exact: true })).toBeVisible();
    });
}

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

const DELETIONS = {
    en: {
        remove: 'Delete project', cancel: 'Cancel', title: (name) => `Delete “${name}”?`,
        moves: ['1 open task moves to the inbox', '3 open tasks move to the inbox'],
        sentence: 'The project is removed for good; its completed tasks stay in Done.',
    },
    fr: {
        remove: 'Supprimer le projet', cancel: 'Annuler', title: (name) => `Supprimer « ${name} » ?`,
        moves: ['1 tâche en cours passe dans la boîte de réception', '3 tâches en cours passent dans la boîte de réception'],
        sentence: 'Le projet est supprimé définitivement ; ses tâches terminées restent dans Terminées.',
    },
};

for (const [language, texts] of Object.entries(DELETIONS)) {
    test(`deleting a project says what moves, with 0, 1 and 3 open tasks, ${language}`, async ({ page }) => {
        const none = await project(page, 'Pond', []);
        const one = await project(page, 'Shed', ['Sweep']);
        const several = await project(page, 'Barn', ['Mulch', 'Stack']);
        const projectId = several.split('/').pop();
        const done = await seedTask(page, 'Already swept', { projectId });
        expect((await page.request.post(`/api/tasks/${done}/complete`)).ok()).toBeTruthy();
        const [parent] = (await (await page.request.get(`/api/projects/${projectId}/tasks`)).json()).filter((task) => task.title === 'Stack');
        await seedStep(page, parent.id, 'Stack the pots');
        expect((await page.request.post('/api/achievements/seen')).ok()).toBeTruthy();
        await choose(page, { language });

        const confirmation = page.getByRole('alertdialog');
        for (const [path, name, moves] of [[none, 'Pond', null], [one, 'Shed', texts.moves[0]], [several, 'Barn', texts.moves[1]]]) {
            await open(page, path);
            await page.getByRole('button', { name: texts.remove, exact: true }).click();
            await expect(confirmation).toHaveAccessibleName(texts.title(name));
            await expect(confirmation.locator('.modal__consequence')).toHaveText(moves ? [moves] : []);
            await expect(confirmation.locator('.modal__question')).toHaveText(texts.sentence);
            await expect(confirmation).toHaveAccessibleDescription(moves ? `${moves} ${texts.sentence}` : texts.sentence);
            await expect(confirmation.getByRole('button')).toHaveText([texts.cancel, texts.remove]);
            await expect(confirmation.getByRole('button').first()).toHaveClass(/button--ghost/);
            await expect(confirmation.getByRole('button').last()).toHaveClass(/button--danger/);
        }

        await expect(confirmation).toHaveCSS('width', '448px');
        await expect(confirmation).toHaveCSS('padding', '24px');
        await expect(confirmation.getByRole('heading')).toHaveCSS('font-size', '20px');
        await expect(confirmation.locator('.modal__consequence')).toHaveCSS('font-size', '18px');
        await expect(confirmation.locator('.modal__consequence')).toHaveCSS('font-weight', '600');
        await confirmation.getByRole('button').last().click();
        await expect(page).toHaveURL(/\/$/);
        await page.goto('/done');
        await expect(page.getByText('Already swept')).toBeVisible();
    });
}

test('the confirmation counts from the project list when the tasks fail to load', async ({ page }) => {
    const path = await project(page, 'Shed', ['Sweep', 'Rake']);
    await page.route('**/api/projects/*/tasks', (route) => route.fulfill({ status: 500, json: { detail: 'No tasks.' } }));
    await page.goto('/');
    await page.locator(`.shell__rail a[href="${path}"]`).click();
    await page.getByRole('button', { name: 'Delete project', exact: true }).click();
    await expect(page.getByRole('alertdialog').locator('.modal__consequence')).toHaveText('2 open tasks move to the inbox');
});

for (const [language, design] of LOOKS) {
    test(`the confirmation of a long project name fits a phone, ${language} ${design}`, async ({ page }) => {
        const name = 'Sphagnum'.padEnd(60, 'magellanicum');
        const path = await project(page, name);
        await choose(page, { language, design });
        await open(page, path);
        await page.getByRole('button', { name: DELETIONS[language].remove, exact: true }).click();
        const confirmation = page.getByRole('alertdialog');
        await expect(confirmation).toHaveAccessibleName(DELETIONS[language].title(name));
        for (const width of [360, 390]) {
            await resize(page, width);
            const panel = await confirmation.boundingBox();
            expect(panel.x).toBeGreaterThan(8);
            expect(panel.x + panel.width).toBeLessThan(width - 8);
            expect(await confirmation.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
            expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
            for (const button of await confirmation.getByRole('button').all()) {
                await expect(button).toBeInViewport({ ratio: 1 });
                expect(await touchHeight(page, button)).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
            }
        }
    });
}

const arrow = (page, language, index) => main(page).getByRole('button', { name: { en: ARROWS, fr: ['Semaine précédente', 'Semaine suivante'] }[language][index], exact: true });
const arrowBoxes = (page, language) => Promise.all([arrow(page, language, 0).boundingBox(), arrow(page, language, 1).boundingBox()]);
const weeksFromToday = async (page, weeks) => {
    const { today } = await (await page.request.get('/api/tasks/upcoming')).json();
    const day = new Date(`${today}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() + 7 * weeks);
    return day.toISOString().slice(0, 10);
};

for (const [index, width, weeks] of [[1, 390, 2], [0, 390, -2], [0, 1280, -2]]) {
    test(`tapping the same place twice on ${ARROWS[index]} at ${width}px goes two weeks`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await open(page, '/upcoming');
        const box = await arrow(page, 'en', index).boundingBox();
        for (const step of [weeks / 2, weeks]) {
            await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
            await expect(page).toHaveURL(new RegExp(`from=${await weeksFromToday(page, step)}$`));
        }
    });
}

for (const [language, design] of LOOKS) {
    test(`the week arrows never move, ${language} ${design}`, async ({ page }) => {
        await choose(page, { language, design });
        await open(page, '/upcoming');
        for (const width of [320, 390, 800, 1440]) {
            await resize(page, width);
            const here = await arrowBoxes(page, language);
            await expect(actions(page)).toHaveCount(2);
            await arrow(page, language, 1).click();
            await expect(actions(page)).toHaveCount(3);
            expect(await arrowBoxes(page, language)).toEqual(here);
            const [previous, thisWeek, next] = await Promise.all((await actions(page).all()).map((button) => button.boundingBox()));
            expect(previous.x + previous.width).toBeLessThanOrEqual(thisWeek.x);
            expect(thisWeek.x + thisWeek.width).toBeLessThanOrEqual(next.x);
            expect(Math.abs(thisWeek.y + thisWeek.height / 2 - next.y - next.height / 2)).toBeLessThan(1);
            expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
            await arrow(page, language, 0).click();
            await expect(actions(page)).toHaveCount(2);
            expect(await arrowBoxes(page, language)).toEqual(here);
        }
    });
}

test('Tab follows the week actions on screen', async ({ page }) => {
    await open(page, '/upcoming');
    await expect(main(page).getByRole('button', { name: 'This week' })).toHaveCount(0);
    await arrow(page, 'en', 0).focus();
    await page.keyboard.press('Tab');
    await expect(arrow(page, 'en', 1)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(actions(page)).toHaveCount(3);
    await arrow(page, 'en', 0).focus();
    await page.keyboard.press('Tab');
    await expect(main(page).getByRole('button', { name: 'This week' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(arrow(page, 'en', 1)).toBeFocused();
});

for (const [from, index, target] of [[null, 1, null], ['2099-12-18', 1, '2099-12-25'], ['2000-01-14', 0, '2000-01-07']]) {
    test(`a second tap before the week loads counts from the week asked for, ${from ?? 'today'}`, async ({ page }) => {
        await open(page, from ? `/upcoming?from=${from}` : '/upcoming');
        let release;
        const held = new Promise((resolve) => { release = resolve; });
        await page.route('**/api/tasks/upcoming?from=*', async (route) => {
            await held;
            await route.continue();
        });
        await arrow(page, 'en', index).click();
        await expect(page).toHaveURL(new RegExp(`from=${target ?? await weeksFromToday(page, 1)}$`));
        await arrow(page, 'en', index).click({ force: true });
        const asked = target ?? await weeksFromToday(page, 2);
        await expect(page).toHaveURL(new RegExp(`from=${asked}$`));
        if (target) await expect(arrow(page, 'en', index)).toBeDisabled();
        release();
        const { days } = await (await page.request.get(`/api/tasks/upcoming?from=${asked}`)).json();
        await expect(main(page).locator('.upcoming__date').first()).toHaveText(new RegExp(`(^|\\D)${Number(days[0].slice(8))}(\\D|$)`));
        await expect(page).toHaveURL(new RegExp(`from=${asked}$`));
    });
}
