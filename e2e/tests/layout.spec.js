import { expect, test } from './support/test.js';
import { parisDay, seedStep, seedTask, switchAdhdOn } from './support/adhd.js';
import { authenticate, DEMO, row, signInFast } from './support/session.js';
import { expectCleanLayout, expectCleanWidths } from './support/layout.js';
import { PAGES } from './support/pages.js';

const longName = (label, length) => `${label}${Date.now().toString(36)}`.padEnd(length, '_repotting_the_ferns');

async function post(page, url, data = {}) {
    const response = await page.request.post(url, { data });
    expect(response.ok(), `${url} answered ${response.status()}`).toBeTruthy();
    return response.status() === 204 ? null : response.json();
}

async function longAccount(page) {
    const friend = longName('friend', 40);
    await authenticate(page, friend, { email: `${friend}@mossyleaf.test`, name: longName('Friend', 60) });
    const { token } = await post(page, '/api/friends/invites');
    const account = longName('gardener', 40);
    await page.context().clearCookies();
    await authenticate(page, account, { email: `${account}@mossyleaf.test`, name: longName('Gardener', 60) });
    await post(page, `/api/friends/invites/${token}/accept`);
    const { friends } = await (await page.request.get('/api/friends')).json();
    await post(page, '/api/goals', { title: longName('Goal', 80), target: 1000, endsOn: parisDay(30), friendIds: friends.map(({ id }) => id) });
    await post(page, '/api/tokens', { name: longName('Token', 60) });
    const project = await post(page, '/api/projects', { name: longName('Project', 60), color: 'moss' });
    const [title, other, step] = [longName('Parent', 200), longName('Other', 200), longName('Step', 200)];
    const parent = await seedTask(page, title, { projectId: project.id, plan: 'today', quadrant: 'do_first', dueOn: parisDay(0) });
    await seedStep(page, parent, step);
    await seedTask(page, other, { projectId: project.id, plan: 'today', quadrant: 'schedule' });
    await seedTask(page, longName('Later', 200), { projectId: project.id, plan: 'tomorrow' });
    await seedTask(page, longName('Inbox', 200), { dueOn: parisDay(-3) });
    await post(page, `/api/tasks/${await seedTask(page, longName('Done', 200), { projectId: project.id, plan: 'today' })}/complete`);
    await post(page, '/api/achievements/seen');
    return { account, project, parent, title, other, step };
}

async function signInLong(page) {
    const long = await longAccount(page);
    await signInFast(page, long.account);
    return long;
}

for (const path of PAGES) {
    test(`nothing is cut off on ${path}`, async ({ page }) => {
        await authenticate(page, DEMO.account);
        await expectCleanLayout(page, path);
    });
}

test('a cut element that only shows once the data arrives still fails the check', async ({ page }) => {
    await authenticate(page, DEMO.account);
    await page.route('**/late-words', async (route) => {
        await page.locator('h1').first().waitFor();
        await page.evaluate(() => new Promise((done) => {
            let frames = 120;
            const next = () => (frames-- ? requestAnimationFrame(next) : done());
            next();
        }));
        await route.fulfill({ body: 'late words that do not fit' });
    });
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', async () => {
        const words = await (await fetch('/late-words')).text();
        document.body.insertAdjacentHTML('afterbegin', `<div style="width: 2rem; overflow: hidden; white-space: nowrap">${words}</div>`);
    }));
    await expect(expectCleanLayout(page, '/credits', [])).rejects.toThrow('late words');
});

test('nothing is cut off on the pages of an account with long names', async ({ page }) => {
    test.slow();
    const long = await signInLong(page);
    for (const path of ['/', '/upcoming', '/all', '/inbox', '/inbox/sort', '/matrix', '/done', '/projects', `/projects/${long.project.id}`, '/friends', '/stats', '/settings']) {
        await expectCleanLayout(page, path);
    }
});

test('nothing is cut off on a French project page with a long name', async ({ page }) => {
    const account = longName('jardinier', 40);
    await authenticate(page, account, { email: `${account}@mossyleaf.test`, name: 'Moss' });
    const project = await post(page, '/api/projects', { name: longName('Projet', 60), color: 'moss' });
    await seedTask(page, 'Arroser la mousse', { projectId: project.id });
    expect((await page.request.patch('/api/me/settings', { data: { language: 'fr' } })).ok()).toBeTruthy();
    await expectCleanLayout(page, `/projects/${project.id}`);
});

test('nothing is cut off in the dialogs of a long task and project', async ({ page }) => {
    test.slow();
    const long = await signInLong(page);
    await page.goto(`/projects/${long.project.id}`);
    const dialog = page.getByRole('dialog');

    await row(page, long.other).getByRole('button', { name: long.other, exact: true }).click();
    await expect(dialog).toBeVisible();
    await expectCleanWidths(page, 'the task editor');
    await dialog.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await expectCleanWidths(page, 'the delete task confirmation');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
    await dialog.getByRole('button', { name: 'Close' }).click();

    await row(page, long.title).first().press('x');
    await expect(page.getByRole('toolbar')).toBeVisible();
    await expectCleanWidths(page, 'the selection bar');
    await page.keyboard.press('Escape');

    await row(page, long.title).first().getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitemradio', { name: 'Plant' }).click();
    await expect(dialog).toBeVisible();
    await expectCleanWidths(page, 'the subtask question');
    await page.keyboard.press('Escape');

    await page.goto(`/projects/${long.project.id}`);
    await page.getByRole('button', { name: 'Edit project' }).click();
    await expect(dialog).toBeVisible();
    await expectCleanWidths(page, 'the project editor');
});

test('nothing is cut off in the goal dialog of a long friend', async ({ page }) => {
    await signInLong(page);
    await page.goto('/friends');
    await page.getByRole('button', { name: 'New goal' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectCleanWidths(page, 'the goal dialog');
});

test('nothing is cut off in ADHD mode with long names', async ({ page }) => {
    test.slow();
    const long = await signInLong(page);
    await switchAdhdOn(page);
    for (const path of ['/', '/inbox', '/inbox/sort', `/focus/${long.parent}`]) await expectCleanLayout(page, path);

    await page.getByRole('button', { name: "I'm stuck" }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectCleanWidths(page, 'the stuck sheet');
});
