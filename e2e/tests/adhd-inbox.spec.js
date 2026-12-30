import { expect, test } from './support/test.js';
import { holdToasts, row, signInFast, unique, written } from './support/session.js';
import { parisDay, seedCardFirst } from './support/adhd.js';
import { expectCleanLayout, SIZES } from './support/layout.js';

async function signInFresh(page) {
    const account = unique('inbox').replace(' ', '-');
    await signInFast(page, account, { email: `${account}@mossyleaf.test`, name: 'Ada' });
}

const nextMondayParis = () => parisDay(((8 - new Date(parisDay(0)).getUTCDay()) % 7) || 7);

async function seed(page, title, data = {}) {
    const response = await page.request.post('/api/tasks', { data: { title, ...data } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id;
}

async function adhdOn(page, path = '/') {
    expect((await page.request.patch('/api/me/settings', { data: { adhdMode: true } })).ok()).toBeTruthy();
    await page.goto(path);
}

const inboxTasks = async (page) => (await page.request.get('/api/tasks/inbox')).json();
const inboxTask = async (page, title) => (await inboxTasks(page)).find((task) => task.title === title);
const projectTasks = async (page, id) => (await page.request.get(`/api/projects/${id}/tasks`)).json();
const group = (page, name) => page.getByRole('group', { name, exact: true });
const chip = (page, row, name) => group(page, row).getByRole('button', { name, exact: true });
const estimateChip = (page, name) => chip(page, 'How long will it take?', name);
const VIEWPORTS = [{ width: 820, height: 1180 }, { width: 1180, height: 820 }];
const COLORS = ['berry', 'honey', 'moss', 'fjord', 'heather', 'blossom', 'lichen', 'rust'];
const NAMES = ['Home', 'Work', 'Garden', 'Kids', 'Health', 'Money', 'Studio', 'Admin'];
const QUADRANT_NAMES = ['Urgent and important', 'Important, not urgent', 'Urgent, not important', 'Neither'];

async function projects(page, count) {
    const made = [];
    for (let index = 0; index < count; index += 1) made.push(await (await page.request.post('/api/projects', { data: { name: NAMES[index], color: COLORS[index] } })).json());
    return made;
}

const patches = (page) => {
    const sent = [];
    page.on('request', (request) => {
        if (request.method() === 'PATCH') sent.push(request.url());
    });
    return sent;
};
const button = (page, name) => page.getByRole('button', { name });
const progress = (page) => page.getByTestId('sort-progress');
const card = (page) => page.getByTestId('sort-card').getByRole('heading');

async function dump(page, lines) {
    await button(page, 'Brain dump').click();
    await page.getByRole('textbox', { name: 'Your thoughts' }).fill(lines.join('\n'));
    await button(page, /^Save \d+ thoughts?$/).click();
}

test('with ADHD mode off, the Inbox offers sorting and selection, and Today only the brain dump', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Loose thought');

    await page.goto('/inbox');
    await expect(row(page, 'Loose thought')).toBeVisible();
    await expect(button(page, 'Sort one at a time')).toBeVisible();
    await expect(button(page, 'Brain dump')).toBeVisible();
    await expect(button(page, 'Select')).toBeVisible();

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
    await expect(button(page, 'Brain dump')).toBeVisible();
    await expect(button(page, 'Sort one at a time')).toHaveCount(0);
    await expect(button(page, 'Select')).toHaveCount(0);
    await expect(page.locator('.page-header__actions button')).toHaveText(['Brain dump']);
});

test('with ADHD mode off, the sorting button follows the queue without a reload', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Planned', { plan: 'today' });
    await page.goto('/inbox');
    await expect(row(page, 'Planned')).toBeVisible();
    await expect(button(page, 'Sort one at a time')).toHaveCount(0);

    await page.getByLabel('New task').fill('Fresh one');
    await page.getByLabel('New task').press('Enter');
    await expect(button(page, 'Sort one at a time')).toBeVisible();

    await row(page, 'Fresh one').getByRole('button', { name: 'Add to today' }).click();
    await expect(button(page, 'Sort one at a time')).toHaveCount(0);
});

test('with ADHD mode off, the inbox is sorted to the end by keyboard and shows no durations', async ({ page }) => {
    await signInFresh(page);
    const first = await seed(page, 'N1');
    for (const title of ['N2', 'N3', 'N4']) await seed(page, title);
    expect((await page.request.post(`/api/tasks/${first}/estimate`, { data: { minutes: 30 } })).ok()).toBeTruthy();
    await page.goto('/inbox');

    await button(page, 'Sort one at a time').press('Enter');
    await expect(page).toHaveURL(/\/inbox\/sort$/);
    await page.reload();

    for (const [index, [title, choice]] of [['N1', /^Today/], ['N2', /^Tomorrow/], ['N3', /^Next week/], ['N4', /^Someday/]].entries()) {
        await expect(progress(page)).toHaveText(`${index + 1} of 4`);
        await expect(card(page)).toHaveText(title);
        await expect(card(page)).toBeFocused();
        await expect(group(page, 'Important?')).toBeVisible();
        await expect(page.getByText('How long will it take?')).toHaveCount(0);
        await expect(page.getByText('30 min')).toHaveCount(0);
        await expect(page.locator('.sort__row')).toHaveCount(1);
        await button(page, choice).press('Enter');
    }
    await expect(page.getByText('All sorted', { exact: true })).toBeVisible();
    await expect(button(page, 'Back to the inbox')).toBeFocused();

    expect((await inboxTask(page, 'N1')).plannedOn).toBe(parisDay(0));
    expect((await inboxTask(page, 'N1')).estimateMinutes).toBe(30);
    expect((await inboxTask(page, 'N2')).plannedOn).toBe(parisDay(1));
    expect((await inboxTask(page, 'N3')).plannedOn).toBe(nextMondayParis());
    expect((await inboxTask(page, 'N4')).plannedOn).toBeNull();
});

for (const [language, design, name] of [['en', 'classic', 'Sort one at a time'], ['en', 'cozy', 'Sort one at a time'], ['fr', 'classic', 'Trier une par une'], ['fr', 'cozy', 'Trier une par une']]) {
    test(`with ADHD mode off, sorting fits every width (${language}, ${design})`, async ({ page }) => {
        await signInFresh(page);
        await projects(page, 2);
        await seed(page, 'A rather long thought about repotting every single fern before winter');
        expect((await page.request.patch('/api/me/settings', { data: { language } })).ok()).toBeTruthy();
        expect((await page.request.patch('/api/me/settings', { data: { design } })).ok()).toBeTruthy();

        await expectCleanLayout(page, '/inbox/sort');
        await expectCleanLayout(page, '/inbox');
        await page.setViewportSize(SIZES.phone);
        expect((await button(page, name).boundingBox()).height).toBeGreaterThanOrEqual(44);
    });
}

test('a brain dump from Today saves each line to the inbox, listed by title', async ({ page }) => {
    await signInFresh(page);
    await adhdOn(page);

    const dialog = page.getByRole('dialog', { name: 'Brain dump' });
    await button(page, 'Brain dump').click();
    await expect(dialog.getByRole('textbox', { name: 'Your thoughts' })).toBeFocused();
    await dialog.getByRole('textbox', { name: 'Your thoughts' }).fill('Call the vet\n\nBuy stamps\nReply to Sam');
    await dialog.getByRole('button', { name: 'Save 3 thoughts' }).click();
    await expect(dialog).toContainText('3 thoughts saved to the inbox.');
    await dialog.getByRole('button', { name: 'Later' }).click();
    await expect(dialog).toBeHidden();

    await page.goto('/inbox');
    await expect(page.locator('.shell__main .task-row')).toContainText(['Buy stamps', 'Call the vet', 'Reply to Sam']);
});

test('Sort them now sorts only the new thoughts', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Old one');
    await adhdOn(page);

    await dump(page, ['First thought', 'Second thought']);
    await button(page, 'Sort them now').click();

    await expect(page).toHaveURL(/\/inbox\/sort$/);
    await expect(progress(page)).toHaveText('1 of 2');
    await expect(card(page)).toHaveText('First thought');
    await button(page, /^Someday/).click();
    await expect(card(page)).toHaveText('Second thought');
    await button(page, /^Someday/).click();
    await expect(page.getByText('All sorted', { exact: true })).toBeVisible();
    await expect(page.getByText('Old one')).toHaveCount(0);
});

test('Today, Tomorrow, Next week and Someday plan the card and move on', async ({ page }) => {
    await signInFresh(page);
    for (const title of ['Q1', 'Q2', 'Q3', 'Q4']) await seed(page, title);
    await seedCardFirst(page);
    await adhdOn(page, '/inbox');

    await button(page, 'Sort one at a time').click();
    await expect(progress(page)).toHaveText('1 of 4');
    await button(page, /^Today/).click();
    await expect(progress(page)).toHaveText('2 of 4');
    await button(page, /^Tomorrow/).click();
    await expect(progress(page)).toHaveText('3 of 4');
    await button(page, /^Next week/).click();
    await expect(progress(page)).toHaveText('4 of 4');
    await button(page, /^Someday/).click();
    await expect(page.getByText('All sorted', { exact: true })).toBeVisible();

    expect((await inboxTask(page, 'Q1')).plannedOn).toBe(parisDay(0));
    expect((await inboxTask(page, 'Q2')).plannedOn).toBe(parisDay(1));
    expect((await inboxTask(page, 'Q3')).plannedOn).toBe(nextMondayParis());
    expect((await inboxTask(page, 'Q4')).plannedOn).toBeNull();

    await button(page, 'See today').click();
    await expect(row(page, 'Q1')).toBeVisible();
});

test('Important? chips set the quadrant in one tap and keep the card', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Plan the trip');
    await adhdOn(page, '/inbox/sort');
    const classified = () => page.waitForResponse((response) => response.url().endsWith('/classify') && response.ok());
    const schedule = chip(page, 'Important?', 'Important, not urgent');

    let response = classified();
    await schedule.click();
    await response;
    expect((await inboxTask(page, 'Plan the trip')).quadrant).toBe('schedule');
    await expect(schedule).toHaveAttribute('aria-pressed', 'true');
    await expect(progress(page)).toHaveText('1 of 1');
    await expect(card(page)).toHaveText('Plan the trip');

    response = classified();
    await schedule.click();
    await response;
    expect((await inboxTask(page, 'Plan the trip')).quadrant).toBeNull();
    await expect(schedule).toHaveAttribute('aria-pressed', 'false');

    await expect(page.getByRole('heading', { name: 'Is it important?' })).toHaveCount(0);
    await expect(button(page, /^Yes$/)).toHaveCount(0);
    await expect(button(page, /^No$/)).toHaveCount(0);
    for (const name of QUADRANT_NAMES) await expect(chip(page, 'Important?', name)).toBeVisible();
});

test('a Project chip moves the card, Inbox moves it back, and a day plans it in its project', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Fix the tap');
    await seed(page, 'Ring mum');
    const [home] = await projects(page, 1);
    await adhdOn(page, '/inbox/sort');
    const sent = patches(page);
    const homeChip = chip(page, 'Project', 'Home');
    const inboxChip = chip(page, 'Project', 'Inbox');
    await expect(progress(page)).toHaveText('1 of 2');
    await expect(inboxChip).toHaveAttribute('aria-pressed', 'true');

    await homeChip.click();
    await expect(homeChip).toHaveAttribute('aria-pressed', 'true');
    await expect(homeChip).toBeFocused();
    await expect(progress(page)).toHaveText('1 of 2');
    await expect(card(page)).toHaveText('Fix the tap');
    await expect(page.getByTestId('sort-status')).toContainText('Moved to Home.');
    expect((await projectTasks(page, home.id)).find((task) => task.title === 'Fix the tap').projectId).toBe(home.id);
    expect(sent).toHaveLength(1);

    await homeChip.click();
    await expect(homeChip).toHaveAttribute('aria-pressed', 'true');
    expect(sent).toHaveLength(1);

    await inboxChip.click();
    await expect(inboxChip).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('sort-status')).toContainText('Back in the inbox.');
    expect((await inboxTask(page, 'Fix the tap')).projectId).toBeNull();
    expect(sent).toHaveLength(2);

    await homeChip.click();
    await expect(homeChip).toHaveAttribute('aria-pressed', 'true');
    expect(sent).toHaveLength(3);
    await button(page, /^Today/).click();
    await expect(progress(page)).toHaveText('2 of 2');
    await expect(card(page)).toHaveText('Ring mum');

    const moved = (await projectTasks(page, home.id)).find((task) => task.title === 'Fix the tap');
    expect(moved.plannedOn).toBe(parisDay(0));
    expect(await inboxTask(page, 'Fix the tap')).toBeUndefined();
});

test('after a move Someday leaves it in the project with no day', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Paint the door');
    const [home] = await projects(page, 1);
    await adhdOn(page, '/inbox/sort');

    await chip(page, 'Project', 'Home').click();
    await expect(chip(page, 'Project', 'Home')).toHaveAttribute('aria-pressed', 'true');
    await button(page, /^Someday/).click();
    await expect(page.getByText('All sorted', { exact: true })).toBeVisible();
    const filed = (await projectTasks(page, home.id)).find((task) => task.title === 'Paint the door');
    expect(filed.plannedOn).toBeNull();
});

test('a user without projects sees no Project row', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Lonely');
    await adhdOn(page, '/inbox/sort');

    await expect(group(page, 'Important?')).toBeVisible();
    await expect(group(page, 'How long will it take?')).toBeVisible();
    await expect(group(page, 'Project')).toHaveCount(0);
});

test('a refused project move shows the error toast and keeps Inbox pressed', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Refused');
    await projects(page, 1);
    await adhdOn(page, '/inbox/sort');
    await page.route('**/api/tasks/*', (route) => (route.request().method() === 'PATCH' ? route.fulfill({ status: 422, json: { detail: 'Refused' } }) : route.continue()));

    await chip(page, 'Project', 'Home').click();
    await expect(page.getByTestId('toast').filter({ hasText: 'Refused' })).toBeVisible();
    await expect(chip(page, 'Project', 'Inbox')).toHaveAttribute('aria-pressed', 'true');
    await expect(chip(page, 'Project', 'Home')).toHaveAttribute('aria-pressed', 'false');
    await expect(progress(page)).toHaveText('1 of 1');
});

for (const viewport of VIEWPORTS) {
    test.describe(`sort on iPad ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true });

        test('every choice shows without a menu, optional rows come before When, targets are 44px', async ({ page }) => {
            await signInFresh(page);
            await projects(page, 8);
            await seed(page, 'Long card', { dueOn: parisDay(2), notes: 'Line one\nLine two\nLine three' });
            await seed(page, 'Second');
            await adhdOn(page, '/inbox/sort');
            await expect(card(page)).toHaveText('Long card');

            const inboxBox = await chip(page, 'Project', 'Inbox').boundingBox();
            expect(inboxBox.y + inboxBox.height).toBeLessThanOrEqual(viewport.height);
            for (const name of [/^Today/, /^Tomorrow/, /^Next week/, /^Someday/]) {
                await button(page, name).scrollIntoViewIfNeeded();
                await expect(button(page, name)).toBeInViewport();
            }
            for (const name of ['Inbox', ...NAMES]) await expect(chip(page, 'Project', name)).toBeVisible();
            for (const name of QUADRANT_NAMES) await expect(chip(page, 'Important?', name)).toBeVisible();
            await expect(page.getByRole('menu')).toHaveCount(0);
            await expect(page.getByRole('menuitem')).toHaveCount(0);

            for (const target of [...await page.locator('.sort__more button').all(), ...await page.locator('.sort__option').all()]) {
                const box = await target.boundingBox();
                expect(box.height).toBeGreaterThanOrEqual(44);
                expect(box.width).toBeGreaterThanOrEqual(44);
            }

            const radius = (locator) => locator.evaluate((element) => getComputedStyle(element).borderTopLeftRadius);
            expect(await radius(button(page, /^Today/))).not.toBe(await radius(chip(page, 'Important?', 'Neither')));

            await expect(page.getByRole('heading', { name: 'Optional', exact: true })).toBeVisible();
            await expect(page.getByText('Set any of these first. Nothing moves on until you choose a day.')).toBeVisible();
            await expect(page.getByText('Choosing a day files the task and shows the next one.')).toBeVisible();
            const follows = (first, second) => first.evaluate((element, other) => Boolean(element.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING), second);
            const inbox = await chip(page, 'Project', 'Inbox').elementHandle();
            const today = await button(page, /^Today/).elementHandle();
            const estimate = await estimateChip(page, '15 min').elementHandle();
            expect(await follows(page.getByRole('heading', { name: 'Optional', exact: true }), inbox)).toBe(true);
            expect(await follows(chip(page, 'Project', 'Inbox'), today)).toBe(true);
            expect(await follows(estimateChip(page, '15 min'), today)).toBe(true);
            expect(await follows(page.getByRole('heading', { name: 'When will you do it?' }), today)).toBe(true);
            expect(await follows(chip(page, 'Important?', 'Neither'), estimate)).toBe(true);
        });
    });
}

test('Delete waits for its toast and can be undone', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'D1');
    await seed(page, 'D2');
    await adhdOn(page, '/inbox/sort');

    await button(page, /^Delete/).click();
    await expect(page.getByTestId('toast')).toBeVisible();
    await holdToasts(page);
    await expect(progress(page)).toHaveText('2 of 2');
    await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
    await expect(card(page)).toHaveText('D1');
    await expect(progress(page)).toHaveText('1 of 2');
    await page.reload();
    expect(await inboxTask(page, 'D1')).toBeDefined();

    await button(page, /^Delete/).click();
    const deleted = page.waitForResponse((response) => response.request().method() === 'DELETE');
    await page.getByTestId('toast').getByRole('button', { name: 'Close' }).click();
    await deleted;
    await page.reload();
    expect(await inboxTask(page, 'D1')).toBeUndefined();
    expect(await inboxTask(page, 'D2')).toBeDefined();
});

test('a pending delete is hidden from the Inbox until Undo', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'D1');
    await seed(page, 'D2');
    await adhdOn(page, '/inbox/sort');
    const deletes = [];
    page.on('request', (request) => {
        if (request.method() === 'DELETE') deletes.push(request.url());
    });

    await button(page, /^Delete/).click();
    await expect(page.getByTestId('toast')).toBeVisible();
    await holdToasts(page);
    await page.getByTestId('sort-stop').click();
    await expect(page).toHaveURL(/\/inbox$/);
    await expect(row(page, 'D2')).toBeVisible();
    await expect(row(page, 'D1')).toHaveCount(0);
    expect(deletes).toEqual([]);

    await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
    await expect(row(page, 'D1')).toBeVisible();
    await page.reload();
    expect(await inboxTask(page, 'D1')).toBeDefined();
});

test('deleting the last undecided task hides Sort one at a time, also after its DELETE', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Keep', { plan: 'today' });
    await seed(page, 'Only one');
    await adhdOn(page, '/inbox/sort');

    await button(page, /^Delete/).click();
    await expect(page.getByTestId('toast')).toBeVisible();
    await holdToasts(page);
    await page.getByTestId('sort-stop').click();
    await expect(button(page, 'Sort one at a time')).toHaveCount(0);
    await expect(row(page, 'Only one')).toHaveCount(0);

    const deleted = page.waitForResponse((response) => response.request().method() === 'DELETE');
    await page.getByTestId('toast').getByRole('button', { name: 'Close' }).click();
    await deleted;
    await expect(row(page, 'Only one')).toHaveCount(0);
    await page.reload();
    expect(await inboxTask(page, 'Only one')).toBeUndefined();
});

test('a duration chip saves the estimate and keeps the card', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'E1');
    await seed(page, 'E2');
    await adhdOn(page, '/inbox/sort');
    const saved = () => page.waitForResponse((response) => response.url().endsWith('/estimate') && response.ok());

    let response = saved();
    await estimateChip(page, '15 min').click();
    await response;
    expect((await inboxTask(page, 'E1')).estimateMinutes).toBe(15);
    await expect(progress(page)).toHaveText('1 of 2');
    await expect(card(page)).toHaveText('E1');
    await expect(estimateChip(page, '15 min')).toHaveAttribute('aria-pressed', 'true');

    response = saved();
    await estimateChip(page, '15 min').click();
    await response;
    expect((await inboxTask(page, 'E1')).estimateMinutes).toBeNull();

    await button(page, /^Today/).click();
    await expect(progress(page)).toHaveText('2 of 2');
    expect((await inboxTask(page, 'E1')).plannedOn).toBe(parisDay(0));
});

test('Stop here keeps what was decided and finishing shows All sorted', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'S1');
    await seed(page, 'S2');
    await adhdOn(page, '/inbox/sort');

    const planned = written(page, '/plan');
    await button(page, /^Today/).click();
    await button(page, 'Stop here').click();
    await expect(page).toHaveURL(/\/inbox$/);
    await planned;
    expect((await inboxTask(page, 'S1')).plannedOn).toBe(parisDay(0));

    await button(page, 'Sort one at a time').click();
    await expect(progress(page)).toHaveText('1 of 1');
    await expect(card(page)).toHaveText('S2');
    await button(page, /^Someday/).click();
    await expect(page.getByText('All sorted', { exact: true })).toBeVisible();
    await expect(page.getByTestId('sort-status')).toContainText('All sorted');
    await expect(page.getByTestId('sort-status')).toHaveAttribute('role', 'status');
    await expect(button(page, 'Back to the inbox')).toBeFocused();
    await button(page, 'Back to the inbox').click();
    await expect(page).toHaveURL(/\/inbox$/);
});

test('B1: the brain dump locks while it saves', async ({ page }) => {
    await signInFresh(page);
    await adhdOn(page);
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await page.route('**/api/tasks/brain-dump', async (route) => {
        await gate;
        await route.continue();
    });

    const dialog = page.getByRole('dialog', { name: 'Brain dump' });
    await button(page, 'Brain dump').click();
    await dialog.getByRole('textbox', { name: 'Your thoughts' }).fill('One\nTwo\nThree');
    await dialog.getByRole('button', { name: 'Save 3 thoughts' }).click();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Your thoughts' })).not.toBeEditable();
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeDisabled();
    release();
    await expect(dialog).toContainText('3 thoughts saved to the inbox.');
});

test('B21: sort options keep their look while a decision saves', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'S1');
    await seed(page, 'S2');
    await adhdOn(page, '/inbox/sort');
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await page.route('**/api/tasks/*/plan', async (route) => {
        await gate;
        await route.continue();
    });

    await button(page, /^Today/).click();
    const tomorrow = button(page, /^Tomorrow/);
    await expect(tomorrow).toBeDisabled();
    expect(await tomorrow.evaluate((element) => getComputedStyle(element).opacity)).toBe('1');
    for (const disabled of [chip(page, 'Important?', 'Neither'), estimateChip(page, '15 min')]) {
        await expect(disabled).toBeDisabled();
        expect(await disabled.evaluate((element) => getComputedStyle(element).opacity)).toBe('1');
    }
    await expect(button(page, 'Stop here')).toBeEnabled();
    release();
});

test('Nothing to sort when every inbox task has a day', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Planned', { plan: 'today' });
    await adhdOn(page, '/inbox');

    await expect(row(page, 'Planned')).toBeVisible();
    await expect(button(page, 'Sort one at a time')).toHaveCount(0);
    await page.goto('/inbox/sort');
    await expect(page.getByText('Nothing to sort')).toBeVisible();
});

test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('the Brain dump button stays reachable and never covers the last row', async ({ page }) => {
        await signInFresh(page);
        for (let index = 1; index <= 30; index += 1) await seed(page, `Task ${String(index).padStart(2, '0')}`, { plan: 'today' });
        await adhdOn(page);

        const last = page.locator('.shell__main .task-row').last();
        await last.scrollIntoViewIfNeeded();
        await expect(button(page, 'Brain dump')).toBeInViewport();
        await last.locator('.task-menu__trigger').click({ trial: true });
        const box = await button(page, 'Brain dump').boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(56);
    });

    test('the sort rows put labels above wrapping chips', async ({ page }) => {
        await signInFresh(page);
        await projects(page, 8);
        await seed(page, 'Phone card');
        await adhdOn(page, '/inbox/sort');

        const label = await page.locator('.sort__label', { hasText: 'Project' }).boundingBox();
        const first = await chip(page, 'Project', 'Inbox').boundingBox();
        expect(label.y + label.height).toBeLessThanOrEqual(first.y);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });

    test('the pill stays on phones and hides during a bulk selection', async ({ page }) => {
        await signInFresh(page);
        await seedCardFirst(page);
        await seed(page, 'Phone task', { plan: 'today' });
        await seed(page, 'Loose phone task');
        await adhdOn(page);

        for (const path of ['/', '/inbox']) {
            await page.goto(path);
            await expect(page.getByTestId('brain-dump')).toBeVisible();
            await expect(page.locator('.page-header').getByRole('button', { name: 'Brain dump' })).toHaveCount(0);
        }
        await page.goto('/');
        await row(page, 'Phone task').getByRole('button', { name: 'More actions for “Phone task”' }).click();
        await page.getByRole('menuitem', { name: 'Select' }).click();
        await expect(page.getByTestId('brain-dump')).toHaveCount(0);
    });
});

