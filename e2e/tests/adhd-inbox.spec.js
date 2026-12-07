import { expect, test } from '@playwright/test';
import { row, signInWithAccount, unique } from './support/session.js';
import { parisDay, seedCardFirst } from './support/adhd.js';

async function signInFresh(page) {
    const account = unique('inbox').replace(' ', '-');
    await page.goto('/login');
    await signInWithAccount(page, account, { email: `${account}@mossyleaf.test`, name: 'Ada' });
    await page.waitForURL('/');
}

const nextMondayParis = () => parisDay(((8 - new Date(parisDay(0)).getUTCDay()) % 7) || 7);

async function seed(page, title, data = {}) {
    const response = await page.request.post('/api/tasks', { data: { title, ...data } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id;
}

async function adhdOn(page, path = '/') {
    expect((await page.request.put('/api/me/adhd-mode', { data: { enabled: true } })).ok()).toBeTruthy();
    await page.goto(path);
}

const inboxTasks = async (page) => (await page.request.get('/api/tasks/inbox')).json();
const inboxTask = async (page, title) => (await inboxTasks(page)).find((task) => task.title === title);
const projectTasks = async (page, id) => (await page.request.get(`/api/projects/${id}/tasks`)).json();
const estimateChip = (page, name) => page.getByTestId('sort-card').getByRole('group', { name: 'How long will it take?' }).getByRole('button', { name });
const button = (page, name) => page.getByRole('button', { name });
const progress = (page) => page.getByTestId('sort-progress');
const card = (page) => page.getByTestId('sort-card').getByRole('heading');

async function dump(page, lines) {
    await button(page, 'Brain dump').click();
    await page.getByRole('textbox', { name: 'Your thoughts' }).fill(lines.join('\n'));
    await button(page, /^Save \d+ thoughts?$/).click();
}

test('with ADHD mode off, Today and the Inbox have no brain dump and no sorting', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Loose thought');

    for (const path of ['/', '/inbox']) {
        await page.goto(path);
        await expect(row(page, 'Loose thought').or(page.getByRole('heading', { name: 'Today' }))).toBeVisible();
        await expect(button(page, 'Brain dump')).toHaveCount(0);
        await expect(button(page, 'Sort one at a time')).toHaveCount(0);
    }
    await page.goto('/');
    await expect(page.locator('.page-header__actions')).toHaveCount(0);
    await page.goto('/inbox/sort');
    await expect(page).toHaveURL(/\/inbox$/);
});

test('a brain dump from Today saves each line to the inbox in order', async ({ page }) => {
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
    await expect(page.locator('.shell__main .task-row')).toContainText(['Call the vet', 'Buy stamps', 'Reply to Sam']);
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

test('Important? sets the quadrant and keeps the card', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Plan the trip');
    await adhdOn(page, '/inbox/sort');

    await button(page, /^Important\?/).click();
    await expect(page.getByRole('heading', { name: 'Is it important?' })).toBeVisible();
    await button(page, 'Back').click();
    await expect(page.getByRole('heading', { name: 'When will you do it?' })).toBeVisible();
    expect((await inboxTask(page, 'Plan the trip')).quadrant).toBeNull();

    await button(page, /^Important\?/).click();
    await button(page, 'Yes').click();
    await expect(page.getByRole('heading', { name: 'Is it urgent?' })).toBeVisible();
    await button(page, 'No').click();
    await expect(page.getByTestId('sort-card').locator('.quadrant-tag')).toContainText('Plant');
    await expect(page.getByRole('heading', { name: 'When will you do it?' })).toBeVisible();
    await expect(progress(page)).toHaveText('1 of 1');
    expect((await inboxTask(page, 'Plan the trip')).quadrant).toBe('schedule');
});

test('Move to a project keeps the card with its tag until a day is chosen', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Fix the tap');
    await seed(page, 'Call mum');
    const project = await (await page.request.post('/api/projects', { data: { name: 'Home', color: 'berry' } })).json();
    await adhdOn(page, '/inbox/sort');
    await expect(progress(page)).toHaveText('1 of 2');
    await expect(card(page)).toHaveText('Fix the tap');

    await button(page, 'Move to a project').click();
    await page.getByRole('menuitem', { name: 'Home' }).click();
    await expect(page.getByTestId('sort-project')).toHaveText('Home');
    await expect(progress(page)).toHaveText('1 of 2');
    await expect(card(page)).toHaveText('Fix the tap');
    await expect(page.getByTestId('sort-status')).toContainText('Moved to Home.');
    await expect(button(page, 'Move to a project')).toBeFocused();

    await button(page, /^Today/).click();
    await expect(progress(page)).toHaveText('2 of 2');
    await expect(card(page)).toHaveText('Call mum');

    const moved = (await projectTasks(page, project.id)).find((task) => task.title === 'Fix the tap');
    expect(moved.projectId).toBe(project.id);
    expect(moved.plannedOn).toBe(parisDay(0));
    expect(await inboxTask(page, 'Fix the tap')).toBeUndefined();
});

test('after a move Someday moves on, and the same project sends nothing', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'Paint the door');
    const project = await (await page.request.post('/api/projects', { data: { name: 'Home', color: 'berry' } })).json();
    await adhdOn(page, '/inbox/sort');
    const patches = [];
    page.on('request', (request) => {
        if (request.method() === 'PATCH') patches.push(request.url());
    });

    await button(page, 'Move to a project').click();
    await page.getByRole('menuitem', { name: 'Home' }).click();
    await expect(page.getByTestId('sort-project')).toHaveText('Home');
    await button(page, 'Move to a project').click();
    await page.getByRole('menuitem', { name: 'Home' }).click();
    await expect(page.getByRole('menu')).toHaveCount(0);
    expect(patches).toHaveLength(1);

    await button(page, /^Someday/).click();
    await expect(page.getByText('All sorted', { exact: true })).toBeVisible();
    const filed = (await projectTasks(page, project.id)).find((task) => task.title === 'Paint the door');
    expect(filed.plannedOn).toBeNull();
});

test('Delete waits for its toast and can be undone', async ({ page }) => {
    await signInFresh(page);
    await seed(page, 'D1');
    await seed(page, 'D2');
    await adhdOn(page, '/inbox/sort');

    await button(page, /^Delete/).click();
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

    await button(page, /^Today/).click();
    await button(page, 'Stop here').click();
    await expect(page).toHaveURL(/\/inbox$/);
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

