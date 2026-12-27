import { expect, test } from './support/test.js';
import { unique } from './support/session.js';
import { MIN_TOUCH_REM, dismissCelebration, freshAccount, parisDay, touchHeight } from './support/adhd.js';

const VIEWPORTS = [{ width: 820, height: 1180 }, { width: 1180, height: 820 }];

async function seed(page, title, data = {}) {
    const response = await page.request.post('/api/tasks', { data: { title, ...data } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id;
}

async function project(page, name) {
    const response = await page.request.post('/api/projects', { data: { name, color: 'berry' } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id;
}

async function adhdOn(page) {
    expect((await page.request.patch('/api/me/settings', { data: { adhdMode: true } })).ok()).toBeTruthy();
    await page.goto('/');
}

const pickCard = (page) => page.getByRole('region', { name: 'Pick one for today' });
const nextUp = (page) => page.getByRole('region', { name: 'Next up' });
const todayOf = (page, title) => pickCard(page).getByRole('button', { name: `Plan “${title}” for today` });
const notNow = (page) => pickCard(page).getByRole('button', { name: 'Not now' });

for (const viewport of VIEWPORTS) {
    test.describe(`${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true });

        test('the pick shows the top project task and Today makes it the Next up card', async ({ page }) => {
            await freshAccount(page);
            const [home, work, garden] = [unique('Boiler'), unique('Report'), unique('Weeds')];
            const ids = [];
            ids.push(await seed(page, home, { projectId: await project(page, 'Home'), quadrant: 'do_first', dueOn: parisDay(2) }));
            await seed(page, work, { projectId: await project(page, 'Work'), quadrant: 'schedule', dueOn: parisDay(10) });
            await seed(page, garden, { projectId: await project(page, 'Garden'), quadrant: 'eliminate', dueOn: parisDay(1) });
            await adhdOn(page);

            await expect(pickCard(page)).toContainText(home);
            await expect(pickCard(page)).toContainText('Home');
            await expect(pickCard(page)).toContainText(/Due .+, in 2 days/);
            await todayOf(page, home).tap();

            await expect(nextUp(page)).toContainText(home);
            await expect(nextUp(page).getByRole('button', { name: 'Start' })).toBeFocused();
            await expect(pickCard(page)).toHaveCount(0);
            const listed = (await (await page.request.get('/api/tasks/today')).json()).today.map((each) => each.id);
            expect(listed).toContain(ids[0]);
        });
    });
}

test.describe('tablet', () => {
    test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

    test('two inbox tasks, Not now twice, then Sort the inbox', async ({ page }) => {
        await freshAccount(page);
        const [a, b] = [unique('Alpha'), unique('Bravo')];
        await seed(page, a, { quadrant: 'do_first' });
        await seed(page, b);
        await adhdOn(page);

        await expect(pickCard(page)).toContainText(a);
        await expect(pickCard(page)).toContainText('Inbox');
        await expect(pickCard(page)).toContainText('Waiting in your inbox');
        await notNow(page).tap();
        await expect(pickCard(page)).toContainText(b);
        await expect(notNow(page)).toBeFocused();
        await notNow(page).tap();

        await expect(page.getByText('Nothing planned today')).toBeVisible();
        await expect(pickCard(page)).toHaveCount(0);
        const sort = page.getByRole('button', { name: 'Sort the inbox' });
        await expect(sort).toBeFocused();
        await sort.tap();
        await expect(page).toHaveURL('/inbox/sort');
    });

    test('inbox top first, then projects, then the rest of the inbox', async ({ page }) => {
        await freshAccount(page);
        const [a, b, p] = [unique('Alpha'), unique('Bravo'), unique('Plant')];
        await seed(page, a, { quadrant: 'do_first' });
        await seed(page, b);
        await seed(page, p, { projectId: await project(page, 'Home'), quadrant: 'schedule' });
        await adhdOn(page);

        await expect(pickCard(page)).toContainText(a);
        await notNow(page).tap();
        await expect(pickCard(page)).toContainText(p);
        await notNow(page).tap();
        await expect(pickCard(page)).toContainText(b);
    });

    test('five Not now end on the plain empty state, a reload starts over', async ({ page }) => {
        await freshAccount(page);
        const home = await project(page, 'Home');
        const titles = [];
        for (const quadrant of ['do_first', 'schedule', 'delegate', 'eliminate', null, null]) {
            const title = unique('Task');
            titles.push(title);
            await seed(page, title, { projectId: home, ...(quadrant ? { quadrant } : {}) });
        }
        await adhdOn(page);

        for (const title of titles.slice(0, 5)) {
            await expect(pickCard(page)).toContainText(title);
            await notNow(page).tap();
        }

        await expect(page.getByText('Nothing planned today')).toBeVisible();
        await expect(pickCard(page)).toHaveCount(0);
        await expect(page.getByText(titles[5])).toHaveCount(0);
        await page.reload();
        await expect(pickCard(page)).toContainText(titles[0]);
    });

    test('clearing Today brings the pick, with the done line', async ({ page }) => {
        await freshAccount(page);
        const [last, waiting] = [unique('Last'), unique('Waiting')];
        await seed(page, last, { plan: 'today' });
        await seed(page, waiting, { projectId: await project(page, 'Home') });
        await adhdOn(page);

        await nextUp(page).getByRole('button', { name: 'Done' }).tap();
        await dismissCelebration(page);

        await expect(page.getByText('Today’s list is clear')).toBeVisible();
        await expect(pickCard(page)).toContainText(waiting);
        await expect(page.getByText('1 done today', { exact: true })).toBeVisible();
    });

    test('focus follows to the pick when the last Next up task moves', async ({ page }) => {
        await freshAccount(page);
        const [last, waiting] = [unique('Last'), unique('Waiting')];
        await seed(page, last, { plan: 'today' });
        await seed(page, waiting, { projectId: await project(page, 'Home') });
        await adhdOn(page);

        await nextUp(page).getByRole('button', { name: 'Tomorrow' }).tap();

        await expect(pickCard(page)).toContainText(waiting);
        await expect(todayOf(page, waiting)).toBeFocused();
    });

    test('controls are touch-sized', async ({ page }) => {
        await freshAccount(page);
        const title = unique('Alpha');
        await seed(page, title);
        await adhdOn(page);

        for (const control of [todayOf(page, title), notNow(page), page.getByRole('button', { name: 'Sort the inbox' })]) {
            await expect(control).toBeVisible();
            expect(await touchHeight(page, control)).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
        }
    });

    test('French', async ({ page }) => {
        await freshAccount(page);
        const title = unique('Chaudière');
        await seed(page, title, { projectId: await project(page, 'Maison') });
        expect((await page.request.patch('/api/me/settings', { data: { language: 'fr' } })).ok()).toBeTruthy();
        await adhdOn(page);

        const card = page.getByRole('region', { name: 'Une tâche pour aujourd’hui' });
        await expect(card).toContainText(title);
        await expect(card).toContainText('Pas maintenant');
        await expect(card).toContainText('Aujourd’hui');
        await expect(page.getByRole('button', { name: `Prévoir « ${title} » aujourd’hui` })).toBeVisible();
    });

    test('with the mode off Today keeps its empty state and never asks for the matrix', async ({ page }) => {
        await freshAccount(page);
        await seed(page, unique('Waiting'), { projectId: await project(page, 'Home') });
        const seen = [];
        page.on('request', (request) => {
            if (new URL(request.url()).pathname === '/api/matrix') seen.push(request.url());
        });

        await page.goto('/');

        await expect(page.getByText('Nothing planned today')).toBeVisible();
        await expect(pickCard(page)).toHaveCount(0);
        expect(seen).toEqual([]);
    });
});
