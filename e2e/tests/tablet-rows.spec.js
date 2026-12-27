import { expect, test } from './support/test.js';
import { written } from './support/session.js';
import { freshAccount, parisDay, seedStep, seedTask } from './support/adhd.js';
import { PAGES } from './support/pages.js';
import { choose, LOOKS, open, resize, rowFaults, rowHeights, seedLongRows, WORDS } from './support/rows.js';

const TALL = 'Rempoter les fougères du balcon avant l\'hiver';
const WATER = 'Arroser la mousse';
const LONGEST = `${WORDS} ${WORDS} ${WORDS}`.slice(0, 200);
const TABLETS = [800, 820, 1024];
const WIDTHS = [390, 481, 600, 768, 769, 900, 1025, 1280, 1440];
const OTHER = PAGES.filter((path) => ['/', '/inbox', '/upcoming', '/all', '/done'].includes(path));

async function seedTablet(page) {
    const project = await seedLongRows(page);
    const projectId = project.split('/').at(-1);
    await seedTask(page, TALL, { projectId, plan: 'today', quadrant: 'do_first' });
    await seedTask(page, WATER, { plan: 'today', quadrant: 'schedule' });
    const task = await seedTask(page, LONGEST, { projectId, plan: 'today', quadrant: 'delegate' });
    const edited = await page.request.patch(`/api/tasks/${task}`, { data: { title: LONGEST, projectId, notes: 'Peat', dueOn: parisDay(12), recurrence: { interval: 2, unit: 'week' } } });
    expect(edited.ok()).toBeTruthy();
    expect((await page.request.post(`/api/tasks/${task}/estimate`, { data: { minutes: 60 } })).ok()).toBeTruthy();
    const step = await seedStep(page, task, LONGEST);
    expect((await page.request.post(`/api/tasks/${step}/plan`, { data: { when: 'today' } })).ok()).toBeTruthy();
    const done = await seedTask(page, `Done: ${TALL}`, { projectId, plan: 'today', quadrant: 'eliminate' });
    expect((await page.request.post(`/api/tasks/${done}/complete`)).ok()).toBeTruthy();
    expect((await page.request.post('/api/achievements/seen')).ok()).toBeTruthy();
    return project;
}

async function faultsAt(page, path, widths, adhd) {
    const found = [];
    await open(page, path);
    await page.locator('.shell__main .task-row').first().waitFor();
    const folded = page.locator('.shell__main button.task-row__folder[aria-expanded="false"]');
    while (await folded.count()) await folded.first().click();
    for (const width of widths) {
        await resize(page, width);
        const result = await page.evaluate(rowFaults, { adhd, label: 8 });
        expect(result.rows).toBeGreaterThan(0);
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (extra > 0) result.found.push(`the page is ${extra}px too wide`);
        found.push(...result.found.map((fault) => `${path} ${width}px${adhd ? ' ADHD' : ''}: ${fault}`));
    }
    return found;
}

const rowOf = (page, title) => page.locator('.matrix .task-row').filter({ has: page.getByRole('button', { name: title, exact: true }) });

const places = (row) => row.evaluate((element) => {
    const [check, main, actions] = ['.drop-check', '.task-row__main', '.task-row__actions'].map((part) => element.querySelector(part).getBoundingClientRect());
    return {
        checkBeside: check.right <= main.left + 0.5 && check.bottom > main.top,
        actionsBelow: actions.top >= main.bottom - 0.5,
        actionsGap: (element.getBoundingClientRect().right - actions.right) / parseFloat(getComputedStyle(document.documentElement).fontSize),
    };
});

for (const [language, design] of LOOKS) {
    test(`task rows stay readable on tablets and wider, ${language} ${design}`, async ({ page }) => {
        test.slow();
        await freshAccount(page);
        const project = await seedTablet(page);
        const found = [];
        for (const adhd of [false, true]) {
            await choose(page, { language, design, adhd });
            found.push(...await faultsAt(page, '/matrix', [...TABLETS, ...WIDTHS], adhd));
            for (const path of [...OTHER, project]) found.push(...await faultsAt(page, path, [...TABLETS, ...WIDTHS], adhd));
        }
        expect(found).toEqual([]);
    });
}

test('a long title stays short and in view in its quadrant on a tablet', async ({ page }) => {
    await freshAccount(page);
    const response = await page.request.post('/api/projects', { data: { name: 'Home improvements and garden', color: 'moss' } });
    expect(response.ok()).toBeTruthy();
    await seedTask(page, TALL, { projectId: (await response.json()).id, quadrant: 'do_first' });
    await seedTask(page, WATER, { quadrant: 'schedule' });
    for (const design of ['classic', 'cozy']) {
        await choose(page, { design });
        await open(page, '/matrix');
        for (const [width, height] of [[820, 800], [800, 900], [769, 800], [820, 1180]]) {
            await resize(page, width, height);
            const where = `${width}x${height} ${design}`;
            const { height: tall } = await rowOf(page, TALL).boundingBox();
            expect(tall, where).toBeLessThanOrEqual(192);
            for (const title of [TALL, WATER]) expect((await places(rowOf(page, title))).checkBeside, `${title} ${where}`).toBe(true);
        }
        for (const title of [TALL, WATER]) {
            const hidden = await rowOf(page, title).evaluate((row) => {
                const list = row.parentElement;
                list.scrollTop = 0;
                return row.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom;
            });
            expect(hidden, `${title} ${design}`).toBeLessThanOrEqual(0.5);
        }
    }
});

test('selecting keeps titles readable and rows no taller on a tablet', async ({ page }) => {
    await freshAccount(page);
    await seedTablet(page);
    for (const adhd of [false, true]) {
        await choose(page, { adhd });
        for (const path of ['/matrix', '/inbox']) {
            await open(page, path);
            await resize(page, 820);
            const rows = page.locator('.shell__main .task-row');
            await expect(rows.first()).toBeVisible();
            const before = await rowHeights(page);
            if (path === '/inbox') await page.locator('.page-header').getByRole('button', { name: 'Select', exact: true }).click();
            else await page.locator('.matrix .task-row__title').first().click({ modifiers: ['ControlOrMeta'] });
            await expect(page.locator(adhd || path === '/inbox' ? '.task-row__selector' : '.task-row--selected').first()).toBeVisible();
            (await rowHeights(page)).forEach((height, index) => expect(height, `${path} ADHD ${adhd} row ${index}`).toBeLessThanOrEqual(before[index]));
            expect((await page.evaluate(rowFaults, { adhd, label: 8 })).found, `${path} ADHD ${adhd}`).toEqual([]);
            await page.keyboard.press('Escape');
        }
    }
});

test('a wrapped row keeps its buttons on their own line, works by keyboard and drags', async ({ page }) => {
    await freshAccount(page);
    await seedTask(page, TALL, { quadrant: 'do_first' });
    await resize(page, 820);
    await open(page, '/matrix');
    const task = rowOf(page, TALL);
    const actions = task.locator('.task-row__actions');
    const narrow = await places(task);
    expect(narrow.actionsBelow).toBe(true);
    expect(narrow.actionsGap).toBeLessThanOrEqual(0.75);
    await resize(page, 1440);
    expect((await places(task)).actionsBelow).toBe(false);
    await resize(page, 820);

    const rest = await task.boundingBox();
    await task.hover();
    await actions.getByRole('button').first().focus();
    expect((await task.boundingBox()).height).toBe(rest.height);

    const planned = written(page, '/plan');
    await page.keyboard.press('Enter');
    await planned;
    await expect(task.getByRole('button', { name: 'Remove from today' })).toBeVisible();
    await task.getByRole('button', { name: /^Plan/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await task.getByRole('button', { name: /^More actions/ }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape');

    const moved = written(page, '/order');
    await task.dragTo(page.locator('.matrix__zone--schedule .matrix__tasks'));
    await moved;
    await expect(page.locator('.matrix__zone--schedule .task-row', { hasText: TALL })).toBeVisible();
});

test('a wrapped row of Upcoming drags to another day', async ({ page }) => {
    await freshAccount(page);
    await choose(page, { adhd: true });
    await seedTask(page, TALL, { plan: 'today' });
    await resize(page, 800);
    await open(page, '/upcoming');
    const days = page.locator('.upcoming__day');
    const task = days.first().locator('.task-row', { hasText: TALL });
    await expect(task).toBeVisible();
    expect((await places(task)).actionsBelow).toBe(true);
    const planned = written(page, '/plan');
    await task.dragTo(days.nth(1).locator('.upcoming__tasks'));
    await planned;
    await expect(days.nth(1).locator('.task-row', { hasText: TALL })).toBeVisible();
    await expect(task).toHaveCount(0);
});
