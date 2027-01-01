import { expect, test } from './support/test.js';
import { parisDay, seedStep, switchAdhdOn } from './support/adhd.js';
import { splitWords } from './support/measure.js';
import { row, signInFast, unique } from './support/session.js';

async function freshAccount(page, adhd = true) {
    const account = unique('next').replace(' ', '-');
    await signInFast(page, account, { email: `${account}@mossyleaf.test`, name: 'Ada' });
    if (!adhd) return;
    await switchAdhdOn(page);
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
const at = (date, utc) => new Date(`${date}T${utc}Z`);
const clock = (zone, moment) => new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', timeZone: zone }).format(moment);
const estimate = async (page, id, minutes) => expect((await page.request.post(`/api/tasks/${id}/estimate`, { data: { minutes } })).ok()).toBeTruthy();
const backToIt = (page) => card(page).getByRole('button', { name: 'Back to it' });
const runFiveMinutes = async (page, id) => {
    await page.goto(`/focus/${id}`);
    await page.getByRole('button', { name: 'Start 5 minutes' }).click();
    await page.getByRole('button', { name: 'Leave' }).click();
    await expect(page).toHaveURL('/');
};

test.describe('Next up', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    for (const [language, prefix] of [['en', 'Was due yesterday, '], ['fr', 'C’était pour hier, ']]) {
        test(`a past deadline reads the same on the card and on its row (${language})`, async ({ page }) => {
            await freshAccount(page);
            const late = unique('Late vet');
            await seed(page, late, { dueOn: parisDay(-1) });
            expect((await page.request.patch('/api/me/settings', { data: { language } })).ok()).toBeTruthy();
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
        expect((await page.request.patch('/api/me/settings', { data: { language: 'fr' } })).ok()).toBeTruthy();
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
        const [id] = await Promise.all(['One', 'Two', 'Three', 'Four'].map((title) => seed(page, unique(title))));
        await page.evaluate((taskId) => localStorage.setItem('mossydew.focus', JSON.stringify({ taskId, minutes: 5, endsAt: Date.now() + 120_000 })), id);
        await page.reload();

        await expect(page.getByText('4 tasks left')).toBeVisible();
        await expect(card(page)).toHaveCount(0);
        await expect(page.getByRole('button', { name: /Everything else today/ })).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Back to it' })).toHaveCount(0);
    });
});

test.describe('Next up time', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    test('the card says when an estimated task would be done', async ({ page }) => {
        await freshAccount(page);
        const [a, b] = [unique('Draft the summary'), unique('Water the ferns')];
        const date = await todayDate(page);
        await estimate(page, await seed(page, a, { quadrant: 'do_first' }), 60);
        await seed(page, b, { quadrant: 'eliminate' });
        await page.clock.install({ time: at(date, '09:37:20') });
        await page.goto('/');

        await expect(card(page)).toContainText(`About 1 h, done around ${clock('Europe/Paris', at(date, '10:40:00'))}`);
        await page.clock.fastForward('05:00');
        await expect(card(page)).toContainText(`done around ${clock('Europe/Paris', at(date, '10:45:00'))}`);

        await card(page).getByRole('button', { name: 'Show another task' }).click();
        await expect(card(page)).toContainText(b);
        await expect(card(page).getByText(/done around/)).toHaveCount(0);
    });

    test('the done-around time follows the account time zone', async ({ page }) => {
        await freshAccount(page);
        expect((await page.request.patch('/api/me/settings', { data: { timezone: 'America/New_York' } })).ok()).toBeTruthy();
        await estimate(page, await seed(page, unique('Draft the summary')), 60);
        const date = await todayDate(page);
        await page.clock.install({ time: at(date, '14:37:20') });
        await page.goto('/');

        await expect(card(page)).toContainText(`done around ${clock('America/New_York', at(date, '15:40:00'))}`);
    });

    test('with Low energy the line drops the duration', async ({ page }) => {
        await freshAccount(page);
        await estimate(page, await seed(page, unique('Big one'), { quadrant: 'do_first' }), 60);
        await estimate(page, await seed(page, unique('Small one'), { quadrant: 'eliminate' }), 15);
        await page.reload();

        const saved = page.waitForResponse((response) => response.url().endsWith('/api/me/low-energy'));
        await page.getByRole('button', { name: 'Low energy today' }).click();
        await saved;

        await expect(card(page)).toContainText('Small, about 15 min');
        await expect(card(page).getByText(/^Done around \d{1,2}:\d{2}$/)).toBeVisible();
        await expect(card(page).getByText(/About 15 min, done/)).toHaveCount(0);
    });

    test('a running timer turns the card into Back to it until it ends', async ({ page }) => {
        await freshAccount(page);
        const [a, b] = [unique('Draft the summary'), unique('Water the ferns')];
        const idA = await seed(page, a, { quadrant: 'do_first' });
        await seed(page, b, { quadrant: 'eliminate' });
        await page.clock.install();
        await page.goto('/');

        await card(page).getByRole('button', { name: 'Start', exact: true }).click();
        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        await page.getByRole('button', { name: 'Leave' }).click();
        await expect(page).toHaveURL('/');

        await expect(card(page)).toContainText(a);
        await expect(card(page).getByText(/^5 min left, until \d{1,2}:\d{2}$/)).toBeVisible();
        await expect(card(page).locator('.next-up__bar')).toBeVisible();
        await expect(card(page).locator('.next-up__actions').getByRole('button')).toHaveCount(1);
        await expect(backToIt(page)).toBeVisible();
        expect(await touchHeight(page, backToIt(page))).toBeGreaterThanOrEqual(MIN_TOUCH_REM);

        await backToIt(page).click();
        await expect(page).toHaveURL(new RegExp(`/focus/${idA}$`));
        await expect(page.locator('.focus-timer__bar')).toBeVisible();
        await page.getByRole('button', { name: 'Leave' }).click();

        await page.clock.fastForward('05:01');
        await expect(card(page).getByRole('button', { name: 'Start', exact: true })).toBeVisible();
        await expect(card(page)).toContainText('Important and urgent');
        await expect(backToIt(page)).toHaveCount(0);
    });

    test('a timer on another Today task shows it first and keeps the suggestion', async ({ page }) => {
        await freshAccount(page);
        const [a, b] = [unique('Draft the summary'), unique('Water the ferns')];
        await seed(page, a, { quadrant: 'do_first' });
        const idB = await seed(page, b, { quadrant: 'eliminate' });
        await page.clock.install();
        await runFiveMinutes(page, idB);

        await expect(card(page)).toContainText(b);
        await expect(backToIt(page)).toBeVisible();
        await expect(row(page, a)).toBeVisible();
        await expect(page.getByRole('button', { name: /^Do “.*” next$/ })).toHaveCount(0);

        await backToIt(page).click();
        await page.getByRole('button', { name: 'Stop', exact: true }).click();
        await page.getByRole('button', { name: 'Leave' }).click();
        await expect(card(page)).toContainText(a);
        await expect(card(page).getByRole('button', { name: 'Start', exact: true })).toBeVisible();
    });

    test('a timer on a task not on Today takes the clear slot', async ({ page }) => {
        await freshAccount(page);
        const project = await (await page.request.post('/api/projects', { data: { name: unique('Garden'), color: 'berry' } })).json();
        const title = unique('Dig the bed');
        const id = await seed(page, title, { plan: undefined, projectId: project.id });
        await page.clock.install();
        await runFiveMinutes(page, id);

        await expect(card(page)).toContainText(title);
        await expect(backToIt(page)).toBeVisible();
        await expect(page.getByRole('region', { name: 'Pick one for today' })).toHaveCount(0);
        await expect(page.getByText('Nothing planned today')).toHaveCount(0);

        await page.clock.fastForward('05:01');
        await expect(page.getByRole('region', { name: 'Pick one for today' })).toBeVisible();
        await expect(page.getByText('Nothing planned today')).toBeVisible();
    });

    async function runOutsideToday(page) {
        await freshAccount(page);
        const project = await (await page.request.post('/api/projects', { data: { name: unique('Garden'), color: 'berry' } })).json();
        const title = unique('Dig the bed');
        const id = await seed(page, title, { plan: undefined, projectId: project.id });
        await page.clock.install();
        return { id, title };
    }

    test('a late answer for the previous timer never replaces the newer task', async ({ page }) => {
        const first = await runOutsideToday(page);
        const second = unique('Water the ferns');
        const secondId = await seed(page, second, { quadrant: 'do_first' });
        await page.goto(`/focus/${first.id}`);
        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        let release;
        const held = new Promise((resolve) => { release = resolve; });
        await page.route(`**/api/tasks/${first.id}`, async (route) => {
            await held;
            await route.continue();
        });
        const asked = page.waitForRequest((request) => request.url().endsWith(`/api/tasks/${first.id}`));
        await page.getByRole('button', { name: 'Leave' }).click();
        await asked;

        await page.evaluate((path) => {
            window.history.pushState(null, '', path);
            window.dispatchEvent(new PopStateEvent('popstate'));
        }, `/focus/${secondId}`);
        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        await page.getByRole('button', { name: 'Leave' }).click();
        await expect(card(page)).toContainText(second);

        const answered = page.waitForResponse((response) => response.url().endsWith(`/api/tasks/${first.id}`));
        release();
        await (await answered).finished();
        await expect(card(page)).toContainText(second);
        await expect(card(page)).not.toContainText(first.title);
    });

    test('leaving Today stops asking to refresh the task it showed from outside', async ({ page }) => {
        const { id, title } = await runOutsideToday(page);
        await runFiveMinutes(page, id);
        await expect(card(page)).toContainText(title);

        await page.locator('.shell__rail').getByRole('link', { name: 'Inbox', exact: true }).click();
        await expect(page).toHaveURL('/inbox');
        await page.getByRole('button', { name: 'Brain dump', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Brain dump' });
        await dialog.getByRole('textbox', { name: 'Your thoughts' }).fill('Buy stamps');
        const written = page.waitForRequest((request) => request.method() === 'POST' && request.url().includes('/api/tasks'));
        await dialog.getByRole('button', { name: /^Save/ }).click();
        const refresh = (await written).headers()['x-refresh'] ?? '';
        expect(refresh).toContain('/api/');
        expect(refresh).not.toContain(`/api/tasks/${id}`);
    });

    test('completing the running task from its row brings the normal card back', async ({ page }) => {
        await freshAccount(page);
        const [a, e] = [unique('Draft the summary'), unique('Old chore')];
        await seed(page, a, { quadrant: 'do_first' });
        const idE = await seed(page, e, { plan: 'date', planDate: parisDay(-3), quadrant: 'eliminate' });
        await page.clock.install();
        await runFiveMinutes(page, idE);

        await expect(card(page)).toContainText(e);
        await page.getByRole('button', { name: /^Waiting from earlier days/ }).click();
        await page.getByRole('checkbox', { name: `Complete “${e}”` }).click();
        await dismissCelebration(page);

        await expect(card(page)).toContainText(a);
        await expect(card(page).getByRole('button', { name: 'Start', exact: true })).toBeVisible();
        await expect(backToIt(page)).toHaveCount(0);
    });
});

const misplacedButtons = (page) => page.locator('.next-up').evaluate((region) => {
    const problems = [];
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const bounds = region.getBoundingClientRect();
    const row = region.querySelector('.next-up__actions').getBoundingClientRect();
    const buttons = [...region.querySelectorAll('.next-up__actions button')];
    const lines = new Map();
    for (const button of buttons) {
        const name = button.textContent.trim();
        const box = button.getBoundingClientRect();
        if (box.left < bounds.left - 0.5 || box.right > bounds.right + 0.5) problems.push(`${name} leaves the card`);
        if (box.width < 2.75 * rem - 0.5 || box.height < 2.75 * rem - 0.5) problems.push(`${name} is ${box.width}x${box.height}`);
        const top = Math.round(button.offsetTop);
        lines.set(top, [...(lines.get(top) ?? []), box]);
    }
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) problems.push('page scrolls sideways');
    if (window.innerWidth < 480) {
        if ([...lines.values()][0].length !== 1) problems.push('the first button shares its line');
        for (const boxes of lines.values()) {
            if (Math.abs(boxes[0].left - row.left) > 1 || Math.abs(boxes.at(-1).right - row.right) > 1) problems.push('a line is not filled');
        }
    }
    return problems;
});

async function brokenButtons(page) {
    const misplaced = await misplacedButtons(page);
    return [...misplaced, ...await page.locator('.next-up__actions button').evaluateAll(splitWords)];
}

async function expectWholeWords(page, count) {
    for (const language of ['en', 'fr']) {
        for (const design of ['classic', 'cozy']) {
            expect((await page.request.patch('/api/me/settings', { data: { language } })).ok()).toBeTruthy();
            expect((await page.request.patch('/api/me/settings', { data: { design } })).ok()).toBeTruthy();
            await page.goto('/');
            await expect(page.locator('html')).toHaveAttribute('lang', language);
            await expect(page.locator('.next-up__actions button')).toHaveCount(count);
            for (const width of [390, 320, 360, 481, 600, 820, 1440]) {
                await page.setViewportSize({ width, height: 844 });
                await expect.poll(() => brokenButtons(page), { message: `${language} ${design} ${width}px`, timeout: 2000 }).toEqual([]);
            }
        }
    }
}

test.describe('Next up buttons keep their words whole', () => {
    test('with Done, Tomorrow and Swap', async ({ page }) => {
        await freshAccount(page);
        await seed(page, unique('Water the ferns'));
        await seed(page, unique('Pay the rent'));

        await expectWholeWords(page, 4);
    });

    test('with a step and Swap', async ({ page }) => {
        await freshAccount(page);
        await seedStep(page, await seed(page, unique('Repot'), { quadrant: 'do_first' }), unique('Buy soil'));
        await seed(page, unique('Pay the rent'), { quadrant: 'eliminate' });

        await expectWholeWords(page, 4);
        await expect(page.getByRole('button', { name: 'Étape faite' })).toBeVisible();
    });

    test('with a single suggestion, then a running timer', async ({ page }) => {
        await freshAccount(page);
        const id = await seed(page, unique('Water the ferns'));
        await page.reload();
        await expectWholeWords(page, 3);

        expect((await page.request.patch('/api/me/settings', { data: { language: 'en' } })).ok()).toBeTruthy();
        await runFiveMinutes(page, id);
        await expectWholeWords(page, 1);
    });
});

test.describe('Next up task menu', () => {
    const more = (page, title) => card(page).getByRole('button', { name: `More actions for “${title}”` });
    const timerEnd = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('mossydew.focus'))?.endsAt ?? null);
    const editor = (page) => page.getByRole('dialog', { name: 'Edit task' });
    const openEditor = async (page, title) => {
        await more(page, title).click();
        await page.getByRole('menuitem', { name: 'Edit' }).click();
    };
    const rename = async (page, title, renamed) => {
        await openEditor(page, title);
        await editor(page).getByRole('textbox', { name: 'Title' }).fill(renamed);
        await editor(page).getByRole('button', { name: 'Save changes' }).click();
        await expect(editor(page)).toBeHidden();
    };
    const confirmDelete = (page) => page.getByRole('alertdialog').getByRole('button', { name: 'Delete task' }).click();
    const expectFocusKept = (page) => expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('#main *')))).toBe(true);

    test('edits the suggested task over Today, by keyboard', async ({ page }) => {
        await freshAccount(page);
        const [title, renamed] = [unique('Fox drawing'), unique('Owl drawing')];
        await seed(page, title);
        await page.goto('/');

        expect(await touchHeight(page, more(page, title))).toBeGreaterThanOrEqual(MIN_TOUCH_REM);
        await more(page, title).focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('menuitem', { name: 'Edit' })).toHaveText('Edit');
        for (const name of ['Focus', 'Select', 'Add a subtask']) await expect(page.getByRole('menuitem', { name })).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(more(page, title)).toBeFocused();

        await rename(page, title, renamed);
        await expect(card(page)).toContainText(renamed);
        await expect(page).toHaveURL('/');
        await expect(more(page, renamed)).toBeFocused();
    });

    test('edits the step the card shows', async ({ page }) => {
        await freshAccount(page);
        const [parent, step, renamed] = [unique('Repot'), unique('Buy soil'), unique('Buy pots')];
        await seedStep(page, await seed(page, parent), step);
        await page.goto('/');

        await rename(page, step, renamed);
        await expect(card(page).locator('.next-up__title')).toHaveText(renamed);
        await expect(card(page)).toContainText(parent);
    });

    test('keeps a running timer, even when the task leaves Today', async ({ page }) => {
        await freshAccount(page);
        const [parent, step, renamed] = [unique('Repot'), unique('Buy soil'), unique('Buy pots')];
        const other = unique('Water the ferns');
        const id = await seedStep(page, await seed(page, parent, { quadrant: 'do_first' }), step);
        await seed(page, other, { quadrant: 'eliminate' });
        await runFiveMinutes(page, id);
        const end = await timerEnd(page);

        await more(page, step).click();
        await page.getByRole('menuitem', { name: 'Make it a standalone task' }).click();
        await expect(card(page)).not.toContainText(parent);
        await rename(page, step, renamed);

        await expect(card(page)).toContainText(renamed);
        await expect(card(page)).not.toContainText(other);
        await expect(backToIt(page)).toBeVisible();
        await expect(card(page).getByText(/^5 min left, until \d{1,2}:\d{2}$/)).toBeVisible();
        expect(await timerEnd(page)).toBe(end);
    });

    test('Delete shows the next suggestion, then the empty state', async ({ page }) => {
        await freshAccount(page);
        const [first, second] = [unique('Fox drawing'), unique('Water the ferns')];
        const id = await seed(page, first, { quadrant: 'do_first' });
        await seed(page, second, { quadrant: 'eliminate' });
        await runFiveMinutes(page, id);

        await more(page, first).click();
        await page.getByRole('menuitem', { name: 'Delete task' }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
        await expect(more(page, first)).toBeFocused();

        await more(page, first).click();
        await page.getByRole('menuitem', { name: 'Delete task' }).click();
        await confirmDelete(page);
        await expect(card(page)).toContainText(second);
        expect(await timerEnd(page)).toBeNull();
        expect((await page.request.get(`/api/tasks/${id}`)).status()).toBe(404);
        await expectFocusKept(page);

        await openEditor(page, second);
        await editor(page).getByRole('button', { name: /^Delete/ }).click();
        await confirmDelete(page);
        await expect(card(page)).toHaveCount(0);
        await expect(page.getByText('Nothing planned today')).toBeVisible();
        await expectFocusKept(page);
    });
});

for (const from of ['menu', 'editor']) {
    test(`deleting a running task that is not on Today from the ${from} keeps the focus on the page`, async ({ page }) => {
        await freshAccount(page);
        const title = unique('Fox drawing');
        const id = await seed(page, title, { plan: 'tomorrow' });
        await page.goto('/');
        await runFiveMinutes(page, id);

        await card(page).getByRole('button', { name: `More actions for “${title}”` }).click();
        if (from === 'editor') {
            await page.getByRole('menuitem', { name: 'Edit' }).click();
            await page.getByRole('dialog', { name: 'Edit task' }).getByRole('button', { name: /^Delete/ }).click();
        } else {
            await page.getByRole('menuitem', { name: 'Delete task' }).click();
        }
        await page.getByRole('alertdialog').getByRole('button', { name: 'Delete task' }).click();

        await expect(card(page)).toHaveCount(0);
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('#main *')))).toBe(true);
    });
}
