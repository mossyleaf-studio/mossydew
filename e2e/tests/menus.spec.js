import { expect, test } from './support/test.js';
import { freshAccount, openFocus, seedStep, seedTask, switchAdhdOn } from './support/adhd.js';
import { seedProjects } from './support/scroll.js';
import { row, unique } from './support/session.js';

const SHORT = { width: 844, height: 390 };
const ROOMY = { width: 1440, height: 900 };

const opener = (page, title) => page.getByRole('button', { name: `More actions for “${title}”`, exact: true });
const bulkBar = (page) => page.getByRole('toolbar', { name: 'Selected tasks' });
const menuOf = (page) => page.getByRole('menu');
const items = (menu) => menu.locator('[role^="menuitem"]');
const scrolled = (menu) => menu.evaluate((element) => element.scrollTop);

async function seedInbox(page) {
    const titles = Array.from({ length: 8 }, (_, index) => unique(`Errand ${index}`));
    const ids = [];
    for (const title of titles) {
        ids.push(await seedTask(page, title, { quadrant: 'do_first' }));
    }
    const step = unique('Step');
    await seedStep(page, ids[3], step);
    await page.goto('/inbox');
    await expect(opener(page, step)).toBeVisible();
    return { titles, step };
}

async function closeMenu(page) {
    await page.keyboard.press('Escape');
    await expect(menuOf(page)).toBeHidden();
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
}

async function openByKeyboard(page, button) {
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(menuOf(page).locator('[role^="menuitem"]:focus')).toBeVisible();
}

async function expectEveryItemReachable(page) {
    const menu = menuOf(page);
    await expect(menu).toBeInViewport({ ratio: 1 });
    for (const item of await items(menu).all()) {
        await item.scrollIntoViewIfNeeded();
        await expect(item).toBeInViewport({ ratio: 1 });
    }
}

async function expectWalkableByKeyboard(page) {
    const menu = menuOf(page);
    const count = await items(menu).count();
    for (const [first, step] of [['Home', 'ArrowDown'], ['End', 'ArrowUp']]) {
        await page.keyboard.press(first);
        for (let press = 0; press < count; press++) {
            await expect(menu.locator(':focus')).toBeInViewport({ ratio: 1 });
            await page.keyboard.press(step);
        }
    }
}

test.describe('on a short touch screen', () => {
    test.use({ viewport: SHORT, hasTouch: true });

    for (const adhd of [false, true]) {
        test(`every item of a row menu can be tapped, ADHD mode ${adhd ? 'on' : 'off'}`, async ({ page }) => {
            await freshAccount(page);
            if (adhd) await switchAdhdOn(page);
            const { titles, step } = await seedInbox(page);

            await opener(page, titles[0]).click();
            await page.getByRole('menuitem', { name: 'Edit' }).click();
            const dialog = page.getByRole('dialog', { name: 'Edit task' });
            await expect(dialog).toBeVisible();
            await page.keyboard.press('Escape');
            await expect(dialog).toBeHidden();

            for (const title of [titles[0], titles[4], titles[7], step]) {
                await opener(page, title).evaluate((element) => element.scrollIntoView({ block: 'center' }));
                await opener(page, title).tap();
                await expectEveryItemReachable(page);
                await closeMenu(page);
            }

            await opener(page, titles[4]).tap();
            await page.getByRole('menuitemradio', { name: 'Unsorted' }).tap();
            await expect(menuOf(page)).toBeHidden();
            await expect(row(page, titles[4])).toHaveClass(/task-row--unsorted/);
        });
    }

    test('scrolling a row menu by wheel or finger chooses nothing', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const title = unique('Scroll');
        await seedTask(page, title);
        await page.goto('/inbox');
        const menu = menuOf(page);

        await opener(page, title).tap();
        await menu.hover();
        await page.mouse.wheel(0, 200);
        await expect.poll(() => scrolled(menu)).toBeGreaterThan(0);
        await closeMenu(page);

        await opener(page, title).tap();
        await expect(menu).toBeInViewport({ ratio: 1 });
        const box = await menu.boundingBox();
        const cdp = await page.context().newCDPSession(page);
        const x = Math.round(box.x + box.width / 2);
        const y = Math.round(box.y + box.height * 0.8);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let distance = 20; distance <= 200; distance += 20) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - distance }] });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await expect.poll(() => scrolled(menu)).toBeGreaterThan(0);
        await expect(menu).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page).toHaveURL(/\/inbox$/);
    });

    test('a row menu is used with the keyboard', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const title = unique('Keys');
        await seedTask(page, title, { quadrant: 'do_first' });
        await page.goto('/inbox');

        await openByKeyboard(page, opener(page, title));
        await expect(menuOf(page)).toBeInViewport({ ratio: 1 });
        await expectWalkableByKeyboard(page);
        await closeMenu(page);
        await expect(opener(page, title)).toBeFocused();

        await openByKeyboard(page, opener(page, title));
        await page.keyboard.press('End');
        await expect(menuOf(page).getByRole('menuitem', { name: 'Delete task' })).toBeFocused();
        await page.keyboard.press('ArrowUp');
        await expect(menuOf(page).getByRole('menuitemradio', { name: 'Unsorted' })).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(row(page, title)).toHaveClass(/task-row--unsorted/);
    });

    test('every choice of the selection bar menus can be reached', async ({ page }) => {
        await freshAccount(page);
        await seedProjects(page, 16);
        const tasks = [unique('First'), unique('Second')];
        for (const task of tasks) {
            await seedTask(page, task);
        }
        await page.goto('/inbox');

        const selectTask = async (task) => {
            await row(page, task).focus();
            await page.keyboard.press('x');
            await expect(bulkBar(page)).toContainText('1 selected');
        };

        await selectTask(tasks[0]);
        for (const name of ['Plan', 'Matrix', 'Move']) {
            const button = bulkBar(page).getByRole('button', { name });
            await button.tap();
            await expectEveryItemReachable(page);
            await closeMenu(page);
            await openByKeyboard(page, button);
            await expectWalkableByKeyboard(page);
            await closeMenu(page);
        }

        await bulkBar(page).getByRole('button', { name: 'Move' }).tap();
        await items(menuOf(page)).last().tap();
        await expect(row(page, tasks[0])).toBeHidden();

        await selectTask(tasks[1]);
        await bulkBar(page).getByRole('button', { name: 'Move' }).focus();
        await page.keyboard.press('Enter');
        await expect(menuOf(page)).toBeFocused();
        await page.keyboard.press('End');
        await expect(items(menuOf(page)).last()).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(row(page, tasks[1])).toBeHidden();
    });

    test('both choices of Not now are on screen', async ({ page }) => {
        await freshAccount(page);
        await switchAdhdOn(page);
        const title = unique('Later');
        await seedTask(page, title, { plan: 'today' });
        await page.goto('/inbox');
        await openFocus(page, title);

        await page.getByRole('button', { name: 'Not now' }).tap();
        await expectEveryItemReachable(page);
        await expect(items(menuOf(page))).toHaveCount(2);
        await page.getByRole('menuitem', { name: 'Next week' }).tap();
        await expect(page).not.toHaveURL(/focus/);
    });
});

async function expectUnscrolled(page, side) {
    const menu = menuOf(page);
    await expect(menu).toHaveAttribute('data-side', side);
    await expect(menu).toBeInViewport({ ratio: 1 });
    expect(await menu.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(0);
    await closeMenu(page);
}

for (const viewport of [ROOMY, { width: 390, height: 844 }]) {
    test(`menus keep their place when there is room, ${viewport.width}x${viewport.height}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await freshAccount(page);
        await seedProjects(page, 2);
        await switchAdhdOn(page);
        const title = unique('Roomy');
        await seedTask(page, title, { plan: 'today' });
        await seedTask(page, unique('Second'), { plan: 'today' });
        await page.goto('/inbox');

        await opener(page, title).click();
        await expectUnscrolled(page, 'bottom');

        await row(page, title).focus();
        await page.keyboard.press('x');
        for (const name of ['Plan', 'Matrix', 'Move']) {
            await bulkBar(page).getByRole('button', { name }).click();
            await expectUnscrolled(page, 'top');
        }
        await bulkBar(page).getByRole('button', { name: 'Deselect all' }).click();

        await openFocus(page, title);
        await page.getByRole('button', { name: 'Not now' }).click();
        await expectUnscrolled(page, 'top');
    });
}

const LONG = 'Renovation of the grandparents farmhouse in Ardèche, phase ';
const NAMES = [`${LONG}1`, `${LONG}2`, 'W'.repeat(60)];

async function seedNamed(page, names) {
    for (const name of names) {
        expect((await page.request.post('/api/projects', { data: { name, color: 'berry' } })).ok()).toBeTruthy();
    }
}

async function expectNothingCutOff(list) {
    await expect(list).toBeInViewport({ ratio: 1 });
    expect(await list.evaluate((element) => [element, ...element.querySelectorAll('*')]
        .filter((node) => node.clientWidth && getComputedStyle(node).position !== 'absolute' && node.scrollWidth > node.clientWidth)
        .map((node) => node.className))).toEqual([]);
}

async function selectForMove(page, names) {
    await freshAccount(page);
    await seedNamed(page, names);
    const title = unique('Moved');
    await seedTask(page, title);
    await page.goto('/inbox');
    await row(page, title).focus();
    await page.keyboard.press('x');
    return { title, move: bulkBar(page).getByRole('button', { name: 'Move' }) };
}

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
    test(`long project names wrap inside the Move menu, ${viewport.width}x${viewport.height}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        const { move } = await selectForMove(page, NAMES);

        await move.click();
        await expectNothingCutOff(menuOf(page));
        for (const name of NAMES) {
            const item = menuOf(page).getByRole('menuitem', { name, exact: true });
            await expect(item).toHaveText(name);
            expect((await item.boundingBox()).height).toBeGreaterThan(45);
        }
    });
}

for (const viewport of [{ width: 320, height: 568 }, SHORT]) {
    test.describe(`with many long project names at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true });

        test('every project of the Move menu is chosen by touch and by keyboard', async ({ page }) => {
            const { title, move } = await selectForMove(page, Array.from({ length: 12 }, (_, index) => `${LONG.slice(2)}${index + 10}`));

            await move.tap();
            await expectNothingCutOff(menuOf(page));
            await expectEveryItemReachable(page);
            await closeMenu(page);
            await openByKeyboard(page, move);
            await expectWalkableByKeyboard(page);
            await page.keyboard.press('End');
            await page.keyboard.press('Enter');
            await expect(row(page, title)).toBeHidden();
        });
    });
}

test('the Project list of the task editor fits a small phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await freshAccount(page);
    await seedNamed(page, NAMES);
    const title = unique('Filed');
    await seedTask(page, title);
    await page.goto('/inbox');
    await opener(page, title).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    const project = page.getByRole('group', { name: 'Project' }).getByRole('combobox');

    await project.click();
    const list = page.getByRole('listbox');
    await expectNothingCutOff(list);
    await list.getByRole('option', { name: NAMES[1], exact: true }).click();
    await expect(project).toHaveText(NAMES[1]);
});

test('a right click opens the row menu, which deletes the task after a confirmation', async ({ page }) => {
    await freshAccount(page);
    const { titles, step } = await seedInbox(page);
    const [title, parent] = [titles[1], titles[3]];
    const confirmation = page.getByRole('alertdialog');
    const remove = page.getByRole('menuitem', { name: 'Delete task' });

    await row(page, step).click({ button: 'right' });
    await remove.click();
    await expect(confirmation).toContainText(`Delete “${step}”?`);
    await confirmation.getByRole('button', { name: 'Cancel' }).click();
    await expect(opener(page, step)).toBeFocused();

    await row(page, parent).click({ button: 'right' });
    await expect(items(menuOf(page)).last()).toHaveText('Delete task');
    await remove.click();
    await expect(confirmation).toContainText('1 subtask deleted too');
    await page.keyboard.press('Escape');
    await expect(opener(page, parent)).toBeFocused();

    await row(page, title).focus();
    await page.keyboard.press('Shift+F10');
    await expect(menuOf(page)).toBeVisible();
    await closeMenu(page);

    await row(page, title).click({ button: 'right' });
    await remove.click();
    await confirmation.getByRole('button', { name: 'Delete task' }).click();
    await expect(page.getByTestId('toast').getByText(`“${title}” deleted.`)).toBeVisible();
    await expect(row(page, title)).toBeHidden();
    await expect(page.locator('#main :focus')).toBeVisible();
});

test('a right release chooses nothing, one menu stays open, and done or selectable rows have none', async ({ page }) => {
    await freshAccount(page);
    const [first, second, done] = ['First', 'Second', 'Done'].map((name) => unique(name));
    for (const title of [first, second]) await seedTask(page, title, { plan: 'today' });
    const id = await seedTask(page, done, { plan: 'today' });
    expect((await page.request.post(`/api/tasks/${id}/complete`)).ok()).toBeTruthy();
    expect((await page.request.post('/api/achievements/seen')).ok()).toBeTruthy();
    await page.goto('/');
    const menu = menuOf(page);

    await row(page, first).hover();
    await page.mouse.down({ button: 'right' });
    await menu.getByRole('menuitem', { name: 'Edit' }).hover();
    await page.mouse.up({ button: 'right' });
    await expect(menu).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await row(page, second).click({ button: 'right', position: { x: 10, y: 10 } });
    await expect(opener(page, second)).toHaveAttribute('data-state', 'open');
    await expect(menu).toHaveCount(1);
    await closeMenu(page);

    await row(page, done).click({ button: 'right' });
    await expect(menu).toHaveCount(0);

    await switchAdhdOn(page);
    await page.goto('/inbox');
    await row(page, first).focus();
    await page.keyboard.press('x');
    await expect(bulkBar(page)).toContainText('1 selected');
    await row(page, second).click({ button: 'right' });
    await expect(menu).toHaveCount(0);
});

async function expectTabBackTo(page, button, keys = ['Tab', 'Shift+Tab']) {
    for (const key of keys) {
        await openByKeyboard(page, button);
        await page.keyboard.press(key);
        await expect(menuOf(page)).toBeHidden();
        await expect(button).toBeFocused();
    }
}

for (const [viewport, adhd] of [[ROOMY, false], [{ width: 360, height: 740 }, false], [ROOMY, true]]) {
    test(`Tab closes a row menu and keeps the focus on its button, ${viewport.width}px, ADHD mode ${adhd ? 'on' : 'off'}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await freshAccount(page);
        if (adhd) await switchAdhdOn(page);
        const titles = ['First', 'Last'].map((name) => unique(name));
        for (const title of titles) await seedTask(page, title);
        await page.goto('/all');
        const last = opener(page, (await page.getByRole('button', { name: /^More actions for/ }).last().getAttribute('aria-label')).match(/“(.*)”/)[1]);

        for (const button of [opener(page, titles[0]), last]) {
            for (const key of ['Tab', 'Shift+Tab']) {
                await button.focus();
                await page.keyboard.press(key);
                const neighbour = await page.evaluateHandle(() => document.activeElement);

                await expectTabBackTo(page, button, [key]);
                await expect(button).toBeInViewport({ ratio: 1 });
                expect(await button.evaluate((element) => element.matches(':focus-visible') && getComputedStyle(element).outlineStyle !== 'none')).toBeTruthy();
                await page.keyboard.press(key);
                expect(await neighbour.evaluate((element) => element === document.activeElement)).toBeTruthy();
            }
        }

        for (const item of ['End', 'ArrowDown']) {
            await openByKeyboard(page, last);
            await page.keyboard.press(item);
            await page.keyboard.press('Tab');
            await expect(menuOf(page)).toBeHidden();
            await expect(last).toBeFocused();
        }
        await expect(page.getByRole('alertdialog')).toHaveCount(0);

        for (const open of [
            () => last.click(),
            () => row(page, titles[0]).click({ button: 'right' }),
            () => row(page, titles[0]).focus().then(() => page.keyboard.press('Shift+F10')),
        ]) {
            await open();
            await expect(menuOf(page)).toBeVisible();
            await page.keyboard.press('Tab');
            await expect(menuOf(page)).toBeHidden();
            await expect(page.locator('.task-menu__trigger:focus')).toBeVisible();
        }
    });
}

test('Tab closes the selection bar menus and Not now, back on their button', async ({ page }) => {
    await freshAccount(page);
    await switchAdhdOn(page);
    const title = unique('Bar');
    await seedTask(page, title, { plan: 'today' });
    await page.goto('/inbox');
    await row(page, title).focus();
    await page.keyboard.press('x');

    for (const name of ['Plan', 'Matrix', 'Move']) {
        await expectTabBackTo(page, bulkBar(page).getByRole('button', { name }));
    }
    await expect(bulkBar(page)).toContainText('1 selected');
    await bulkBar(page).getByRole('button', { name: 'Deselect all' }).click();

    await openFocus(page, title);
    await expectTabBackTo(page, page.getByRole('button', { name: 'Not now' }));
    await expect(page).toHaveURL(/focus/);
});

test('Tab in a row menu leaves the Undo toast on screen', async ({ page }) => {
    await freshAccount(page);
    await switchAdhdOn(page);
    const titles = ['Done', 'Kept'].map((name) => unique(name));
    for (const title of titles) await seedTask(page, title);
    await page.goto('/all');
    const undo = page.getByTestId('toast').getByRole('button', { name: 'Undo' });

    await page.getByRole('checkbox', { name: `Complete “${titles[0]}”` }).click();
    await page.getByRole('dialog', { name: 'New achievement' }).getByRole('button', { name: 'Continue' }).click();
    await expect(undo).toBeVisible();
    await opener(page, titles[1]).focus();
    await page.keyboard.press('Enter');
    await expect(menuOf(page)).toBeVisible();
    await page.keyboard.press('Tab');

    await expect(menuOf(page)).toBeHidden();
    await expect(opener(page, titles[1])).toBeFocused();
    await expect(undo).toBeVisible();
});
