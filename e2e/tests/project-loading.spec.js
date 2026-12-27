import { expect, test } from './support/test.js';
import { signInFast, unique } from './support/session.js';

test.beforeEach(async ({ page }) => {
    const account = unique('bryum').replace(' ', '-');
    await signInFast(page, account, { email: `${account}@mossyleaf.test`, name: 'Moss' });
});

const main = (page) => page.locator('.shell__main');
const heading = (page) => main(page).getByRole('heading', { level: 1 });
const subtitle = (page) => main(page).locator('.page-header__subtitle');
const refusal = (page) => main(page).locator('.empty-state');
const composer = (page) => main(page).locator('.task-composer');

async function createProject(page, name, titles = []) {
    const { id } = await (await page.request.post('/api/projects', { data: { name, color: 'fjord' } })).json();
    for (const title of titles) {
        expect((await page.request.post('/api/tasks', { data: { title, projectId: id } })).ok()).toBeTruthy();
    }
    return id;
}

async function visit(page, path) {
    await page.evaluate((url) => {
        window.history.pushState({}, '', url);
        window.dispatchEvent(new PopStateEvent('popstate'));
    }, path);
}

async function held(page, pattern, answer = (route) => route.continue()) {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await page.route(pattern, async (route) => {
        await gate;
        await answer(route);
    });
    return release;
}

const failing = (detail) => (route) => route.fulfill({ status: 500, json: { detail } });

for (const [locale, titles, count] of [
    ['en', [], 'Nothing open'],
    ['en', ['Water'], '1 open task'],
    ['en', ['Water', 'Weed'], '2 open tasks'],
    ['fr', [], 'Rien en cours'],
    ['fr', ['Water'], '1 tâche en cours'],
    ['fr', ['Water', 'Weed'], '2 tâches en cours'],
]) {
    test(`no count while the tasks load, then “${count}”`, async ({ page }) => {
        const id = await createProject(page, 'Shed', titles);
        await page.context().addCookies([{ name: 'locale', value: locale, url: page.url() }]);
        await page.goto('/projects');
        const release = await held(page, `**/api/projects/${id}/tasks`);
        await main(page).locator('.projects__link', { hasText: 'Shed' }).click();

        await expect(heading(page)).toHaveText('Shed');
        await expect(composer(page)).toBeVisible();
        await expect(subtitle(page)).toHaveText('');
        await expect(refusal(page)).toHaveCount(0);
        await expect(main(page).locator('.task-row')).toHaveCount(0);
        release();

        await expect(subtitle(page)).toHaveText(count);
        await expect(main(page).locator('.task-row')).toHaveCount(titles.length);
        await expect(refusal(page)).toHaveCount(titles.length ? 0 : 1);
    });
}

for (const width of [1280, 360]) {
    for (const locale of ['en', 'fr']) {
        for (const name of ['Shed', 'Renovation plans', 'Kitchen garden plan', 'A very long project name that fills sixty characters, yes ok']) {
            for (const titles of [[], ['Water']]) {
                test(`the composer stays put at ${width}px, ${locale}, ${name.length} letters, ${titles.length} open`, async ({ page }) => {
                    const id = await createProject(page, name, titles);
                    await page.context().addCookies([{ name: 'locale', value: locale, url: page.url() }]);
                    await page.setViewportSize({ width, height: 800 });
                    await page.goto('/projects');
                    const release = await held(page, `**/api/projects/${id}/tasks`);
                    await main(page).locator('.projects__link', { hasText: name }).click();
                    await expect(subtitle(page)).toHaveText('');
                    await page.evaluate(() => document.fonts.ready);
                    const { y } = await composer(page).boundingBox();
                    release();

                    await expect(subtitle(page)).not.toHaveText('');
                    await expect(main(page).locator('.select-toggle')).toHaveCount(titles.length);
                    expect((await composer(page).boundingBox()).y).toBe(y);
                });
            }
        }
    }
}

test('a project created elsewhere is shown when its address is opened in the app', async ({ page }) => {
    await expect(heading(page)).toBeVisible();
    const id = await createProject(page, 'Elsewhere', ['Water']);
    await visit(page, `/projects/${id}`);

    await expect(heading(page)).toHaveText('Elsewhere');
    await expect(heading(page)).toHaveAttribute('class', /toned/);
    await expect(subtitle(page)).toHaveText('1 open task');
    await expect(main(page).locator('.task-row', { hasText: 'Water' })).toBeVisible();
    await expect(page.locator('.shell__rail .nav-menu__link--project')).toContainText(['Elsewhere']);
});

for (const visited of [true, false]) {
    test(`a project deleted elsewhere reads as missing from the rail, ${visited ? 'seen before' : 'never seen'}`, async ({ page }) => {
        const id = await createProject(page, 'Shed', ['Water']);
        await page.goto('/projects');
        const link = page.locator('.shell__rail .nav-menu__link--project', { hasText: 'Shed' });
        if (visited) {
            await link.click();
            await expect(subtitle(page)).toHaveText('1 open task');
            await page.locator('.shell__rail').getByRole('link', { name: 'Today' }).click();
            await expect(heading(page)).toHaveText('Today');
        }
        expect((await page.request.delete(`/api/projects/${id}`)).ok()).toBeTruthy();
        await link.click();

        await expect(refusal(page)).toContainText('Project not found');
    });
}

test('“not found” waits for a list asked for after the address was opened', async ({ page }) => {
    await expect(heading(page)).toBeVisible();
    await page.route('**/api/projects/*/tasks', (route) => route.fulfill({ json: [] }));
    const release = await held(page, '**/api/projects');
    const listed = page.waitForResponse('**/api/projects/*/tasks');
    await visit(page, '/projects/01ARZ3NDEKTSV4RRFFQ69G5FAV');
    await listed;
    await expect(refusal(page)).toHaveCount(0);
    release();

    await expect(refusal(page)).toContainText('Project not found');
});

for (const broken of ['**/api/projects', '**/api/projects/*/tasks']) {
    test(`an unknown project is not available, not missing, when ${broken} fails`, async ({ page }) => {
        await expect(heading(page)).toBeVisible();
        const id = await createProject(page, 'Later');
        await page.route(broken, failing('The database sleeps.'));
        if (broken.endsWith('tasks')) await page.route('**/api/projects', (route) => route.fulfill({ json: [] }));
        await visit(page, `/projects/${id}`);

        await expect(refusal(page)).toContainText('Project not available');
        await expect(refusal(page)).toContainText('The database sleeps.');
        await expect(refusal(page)).not.toContainText('Project not found');
        await expect(refusal(page).getByRole('button', { name: 'All projects' })).toBeVisible();

        await page.unroute(broken);
        await page.unroute('**/api/projects');
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await expect(heading(page)).toHaveText('Later');
        await expect(subtitle(page)).toHaveText('Nothing open');
    });
}

test('an unknown project opened offline says it is not available, in French', async ({ page }) => {
    await page.context().addCookies([{ name: 'locale', value: 'fr', url: page.url() }]);
    await page.goto('/');
    await expect(heading(page)).toBeVisible();
    await page.route('**/api/projects**', (route) => route.abort());
    await visit(page, '/projects/01ARZ3NDEKTSV4RRFFQ69G5FAV');

    await expect(refusal(page)).toContainText('Projet indisponible');
    await expect(refusal(page)).toContainText('Une erreur est survenue');
});

for (const [status, late] of [[500, 'a failure'], [404, 'a refusal']]) {
    test(`${late} of the project left behind changes nothing`, async ({ page }) => {
        const slow = await createProject(page, 'Slow');
        await createProject(page, 'Quick');
        await page.goto('/projects');
        const release = await held(page, `**/api/projects/${slow}/tasks`, (route) => route.fulfill({ status, json: { detail: 'Too late.' } }));
        await main(page).locator('.projects__link', { hasText: 'Slow' }).click();
        await expect(heading(page)).toHaveText('Slow');
        await page.locator('.shell__rail .nav-menu__link--project', { hasText: 'Quick' }).click();
        await expect(subtitle(page)).toHaveText('Nothing open');
        const answered = page.waitForResponse(`**/api/projects/${slow}/tasks`);
        release();
        await (await answered).finished();

        await expect(heading(page)).toHaveText('Quick');
        await expect(subtitle(page)).toHaveText('Nothing open');
        await expect(page.locator('.toast')).toHaveCount(0);
    });
}

test('a deleted project never reads as missing on the way to Today', async ({ page }) => {
    const id = await createProject(page, 'Shed');
    await page.goto(`/projects/${id}`);
    await expect(heading(page)).toHaveText('Shed');
    await page.evaluate(() => {
        window.refusals = 0;
        new MutationObserver(() => { if (document.querySelector('.shell__main .empty-state__title')?.textContent.startsWith('Project not')) window.refusals += 1; })
            .observe(document.body, { childList: true, subtree: true, characterData: true });
    });

    await page.getByRole('button', { name: 'Delete project' }).click();
    await page.getByRole('alertdialog').getByRole('button').last().click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.toast')).toContainText('“Shed” deleted.');
    expect(await page.evaluate(() => window.refusals)).toBe(0);
});
