import { expect, test } from '@playwright/test';
import { row, signInWithAccount, unique } from './support/session.js';
import { seedCardFirst, seedStep } from './support/adhd.js';

test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

const MIN_TOUCH_REM = 2.75;

async function signInFresh(page) {
    const account = unique('undo').replace(' ', '-');
    await page.goto('/login');
    await signInWithAccount(page, account, { email: `${account}@mossyleaf.test`, name: 'Ada' });
    await page.waitForURL('/');
}

async function seed(page, title, data = {}) {
    const response = await page.request.post('/api/tasks', { data: { title, plan: 'today', ...data } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id;
}

async function adhdOn(page) {
    expect((await page.request.put('/api/me/adhd-mode', { data: { enabled: true } })).ok()).toBeTruthy();
    await page.goto('/');
}

async function warmUp(page) {
    const id = await seed(page, unique('Warm up'));
    expect((await page.request.post(`/api/tasks/${id}/complete`)).ok()).toBeTruthy();
    expect((await page.request.post('/api/achievements/seen')).ok()).toBeTruthy();
}

async function start(page, count = 3) {
    await signInFresh(page);
    await warmUp(page);
    await seedCardFirst(page);
    const titles = [];
    for (let index = 0; index < count; index += 1) {
        titles.push(unique(`Task ${'ABC'[index]}`));
        await seed(page, titles[index]);
    }
    await adhdOn(page);
    return titles;
}

const touchHeight = async (page, locator) => {
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    return (await locator.evaluate((element) => element.offsetHeight)) / rem;
};

const centreHit = (locator) => locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
});
const timerValue = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('mossydew.focus')));
const focusDone = (page) => page.locator('.focus__actions').getByRole('button', { name: 'Done', exact: true });

const toast = (page) => page.getByTestId('toast');
const undo = (page) => toast(page).getByRole('button', { name: 'Undo' });
const rows = (page) => page.locator('.shell__main .task-row');
const xp = (page) => page.locator('.shell__rail .xp-bar__track');
const doneToday = (page) => page.locator('.page-section', { has: page.getByRole('heading', { name: /Done today/ }) });
const check = (page, title, verb) => row(page, title).getByRole('checkbox', { name: `${verb} “${title}”` });
const playerXp = async (page) => (await (await page.request.get('/api/player')).json()).xp;

test('ADHD on: a completed row stays in place, shown done, while the XP rises, then settles in Done today', async ({ page }) => {
    const [, b, c] = await start(page);
    const before = await xp(page).getAttribute('aria-valuenow');

    await check(page, b, 'Complete').click();

    await expect(toast(page).filter({ hasText: `Done: “${b}”` })).toBeVisible();
    expect(await touchHeight(page, undo(page))).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
    const close = toast(page).getByRole('button', { name: 'Close' });
    expect(await touchHeight(page, close)).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
    expect(await close.evaluate((element) => element.offsetWidth / parseFloat(getComputedStyle(document.documentElement).fontSize))).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
    await expect(rows(page).nth(1)).toContainText(b);
    await expect(check(page, b, 'Reopen')).toHaveAttribute('aria-checked', 'true');
    await expect(doneToday(page).locator('.task-row', { hasText: b })).toHaveCount(0);
    await expect(xp(page)).not.toHaveAttribute('aria-valuenow', before);

    await toast(page).getByRole('button', { name: 'Close' }).click();

    await expect(doneToday(page).locator('.task-row', { hasText: b })).toBeVisible();
    await expect(rows(page).nth(1)).toContainText(c);
});

test('ADHD on: Undo reopens the task and gives the XP back', async ({ page }) => {
    const [, b] = await start(page);
    const before = await playerXp(page);

    await check(page, b, 'Complete').click();
    await undo(page).click();

    await expect(check(page, b, 'Complete')).toHaveAttribute('aria-checked', 'false');
    await expect(rows(page).nth(1)).toContainText(b);
    await expect.poll(() => playerXp(page)).toBe(before);
    await page.reload();
    await expect(check(page, b, 'Complete')).toHaveAttribute('aria-checked', 'false');
});

test('ADHD on: tapping the held check again reopens it and closes its toast', async ({ page }) => {
    const [, b] = await start(page);

    await check(page, b, 'Complete').click();
    await expect(toast(page).filter({ hasText: `Done: “${b}”` })).toBeVisible();
    await check(page, b, 'Reopen').click();

    await expect(toast(page).filter({ hasText: `Done: “${b}”` })).toHaveCount(0);
    await expect(check(page, b, 'Complete')).toHaveAttribute('aria-checked', 'false');
    await page.reload();
    await expect(check(page, b, 'Complete')).toHaveAttribute('aria-checked', 'false');
});

test('ADHD on: bulk complete shows one toast and Undo reopens both', async ({ page }) => {
    const [a, b] = await start(page, 2);

    await row(page, a).getByRole('button', { name: `More actions for “${a}”` }).click();
    await page.getByRole('menuitem', { name: 'Select' }).click();
    await row(page, b).locator('.task-row__title').click();
    await page.getByRole('toolbar', { name: 'Selected tasks' }).getByRole('button', { name: 'Complete' }).click();

    await expect(toast(page).filter({ hasText: 'Done:' })).toHaveCount(1);
    await expect(toast(page).filter({ hasText: 'Done:' })).toContainText('Done: 2 tasks');
    await expect(check(page, a, 'Reopen')).toHaveAttribute('aria-checked', 'true');
    await expect(check(page, b, 'Reopen')).toHaveAttribute('aria-checked', 'true');

    await undo(page).click();

    await expect(check(page, a, 'Complete')).toHaveAttribute('aria-checked', 'false');
    await expect(check(page, b, 'Complete')).toHaveAttribute('aria-checked', 'false');
});

test('B15: reopening one task of a bulk toast keeps the toast for the other', async ({ page }) => {
    const [a, b] = await start(page, 2);

    await row(page, a).getByRole('button', { name: `More actions for “${a}”` }).click();
    await page.getByRole('menuitem', { name: 'Select' }).click();
    await row(page, b).locator('.task-row__title').click();
    await page.getByRole('toolbar', { name: 'Selected tasks' }).getByRole('button', { name: 'Complete' }).click();
    await expect(toast(page).filter({ hasText: 'Done: 2 tasks' })).toHaveCount(1);

    await check(page, a, 'Reopen').click();

    await expect(toast(page).filter({ hasText: 'Done:' })).toHaveCount(1);
    await expect(toast(page).filter({ hasText: 'Done:' })).toContainText(`Done: “${b}”`);
    await undo(page).click();
    await expect(check(page, b, 'Complete')).toHaveAttribute('aria-checked', 'false');
});

test('ADHD off: the toast close button keeps its size', async ({ page }) => {
    await signInFresh(page);
    const title = unique('Plain');
    await seed(page, title);
    await page.goto('/');
    await page.route('**/api/tasks/*/complete', (route) => route.fulfill({ status: 500 }));

    await check(page, title, 'Complete').click();

    const close = toast(page).getByRole('button', { name: 'Close' });
    await expect(close).toBeVisible();
    expect(await touchHeight(page, close)).toBeLessThan(MIN_TOUCH_REM);
});

test('ADHD on: Done on the Focus screen can be undone', async ({ page }) => {
    await signInFresh(page);
    await warmUp(page);
    const title = unique('Focus');
    const id = await seed(page, title);
    await adhdOn(page);

    await page.goto(`/focus/${id}`);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page.locator('.empty-state__title', { hasText: `“${title}” is done` })).toBeVisible();
    expect(await centreHit(page.getByRole('button', { name: 'Back to Today' }))).toBe(true);
    await undo(page).click();

    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    expect(await timerValue(page)).toBeNull();
});

for (const [label, size] of [['portrait', { width: 820, height: 1180 }], ['landscape', { width: 1180, height: 820 }]]) {
    test(`ADHD on, iPad ${label}: after Step done on Focus the toast leaves the next Step done and the step check free`, async ({ page }) => {
        await page.setViewportSize(size);
        await signInFresh(page);
        await warmUp(page);
        const parent = await seed(page, unique('Fox drawing'));
        for (const name of ['Step 1', 'Step 2', 'Step 3']) await seedStep(page, parent, unique(name));
        await adhdOn(page);
        await page.goto(`/focus/${parent}`);
        const stepDone = page.locator('.focus__actions').getByRole('button', { name: 'Step done' });

        await stepDone.click();

        await expect(undo(page)).toBeVisible();
        await expect(page.getByText('1 / 3 steps done')).toBeVisible();
        expect(await centreHit(page.locator('.focus__step').getByRole('checkbox'))).toBe(true);
        await stepDone.scrollIntoViewIfNeeded();
        expect(await centreHit(stepDone)).toBe(true);
        await stepDone.click();
        await expect(page.getByText('2 / 3 steps done')).toBeVisible();
    });
}

test('ADHD on: on Focus the toast sits at the top centre, on Today at the bottom right', async ({ page }) => {
    await signInFresh(page);
    await warmUp(page);
    await seedCardFirst(page);
    const focused = await seed(page, unique('Focused'));
    await seed(page, unique('Other'));
    const bTitle = unique('Listed');
    await seed(page, bTitle);
    await adhdOn(page);
    const viewport = page.viewportSize();

    await page.goto(`/focus/${focused}`);
    await focusDone(page).click();
    const high = await toast(page).first().boundingBox();
    expect(high.y).toBeLessThan(viewport.height * 0.25);
    expect(Math.abs(high.x + high.width / 2 - viewport.width / 2)).toBeLessThan(16);
    expect(await touchHeight(page, toast(page).first().getByRole('button', { name: 'Close' }))).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);

    await page.goto('/');
    await check(page, bTitle, 'Complete').click();
    const low = await toast(page).filter({ hasText: bTitle }).boundingBox();
    expect(low.y + low.height).toBeGreaterThan(viewport.height / 2);
    expect(low.x + low.width).toBeGreaterThan(viewport.width / 2);
    expect(await touchHeight(page, toast(page).filter({ hasText: bTitle }).getByRole('button', { name: 'Close' }))).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
});

test('ADHD on: Undo of a Focus Done brings the running timer back with its end time', async ({ page }) => {
    await signInFresh(page);
    await warmUp(page);
    const title = unique('Timed');
    const id = await seed(page, title);
    await adhdOn(page);
    await page.goto(`/focus/${id}`);
    await page.getByRole('button', { name: 'Start 5 minutes' }).click();
    const before = await timerValue(page);

    await focusDone(page).click();
    await expect(page.locator('.empty-state__title', { hasText: `“${title}” is done` })).toBeVisible();
    await expect.poll(() => timerValue(page)).toBeNull();
    await undo(page).click();

    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.locator('.focus-timer__bar')).toHaveAttribute('aria-valuetext', /min left/);
    await expect(page.getByRole('button', { name: 'Start 5 minutes' })).toHaveCount(0);
    expect((await timerValue(page)).endsAt).toBe(before.endsAt);
});

test('ADHD on: the rail XP is up to date after a completion on Focus', async ({ page }) => {
    await signInFresh(page);
    await warmUp(page);
    const title = unique('Xp');
    const id = await seed(page, title);
    await adhdOn(page);
    const before = await xp(page).getAttribute('aria-valuenow');

    await page.goto(`/focus/${id}`);
    await focusDone(page).click();
    await expect(page.locator('.empty-state__title', { hasText: `“${title}” is done` })).toBeVisible();
    await page.getByRole('button', { name: 'Back to Today' }).click();

    await expect(page).toHaveURL('/');
    await expect(page.locator('.shell__rail')).toBeVisible();
    await expect(xp(page)).not.toHaveAttribute('aria-valuenow', before);
});

test('ADHD on: undoing the last subtask reopens it and its parent (S3, S4)', async ({ page }) => {
    await signInFresh(page);
    await warmUp(page);
    await seedCardFirst(page);
    const parent = await seed(page, unique('Parent'));
    const step = unique('Step');
    const response = await page.request.post(`/api/tasks/${parent}/subtasks`, { data: { title: step } });
    expect(response.ok()).toBeTruthy();
    const child = (await response.json()).id;
    await adhdOn(page);
    const isDone = async (id) => (await (await page.request.get(`/api/tasks/${id}`)).json()).done;

    await page.locator('.task-list__subtasks .task-row', { hasText: step }).getByRole('checkbox', { name: `Complete “${step}”` }).click();
    await expect(toast(page).filter({ hasText: `Done: “${step}”` })).toBeVisible();
    await expect.poll(() => isDone(parent)).toBe(true);

    await undo(page).click();

    await expect.poll(() => isDone(parent)).toBe(false);
    await expect.poll(() => isDone(child)).toBe(false);
});

test('ADHD off: completing shows no Undo and the row moves to Done today at once', async ({ page }) => {
    await signInFresh(page);
    await warmUp(page);
    const title = unique('Plain');
    await seed(page, title);
    await page.goto('/');

    await check(page, title, 'Complete').click();

    await expect(doneToday(page).locator('.task-row', { hasText: title })).toBeVisible();
    await expect(undo(page)).toHaveCount(0);
});
