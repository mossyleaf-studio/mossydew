import { expect, test } from './support/test.js';
import { authenticate, DEMO, written } from './support/session.js';
import { freshAccount, MIN_TOUCH_REM, parisDay, seedStep, seedTask, touchHeight } from './support/adhd.js';
import { measureLayout, splitWords } from './support/measure.js';
import { PAGES } from './support/pages.js';

const LOOKS = [['en', 'classic'], ['en', 'cozy'], ['fr', 'classic'], ['fr', 'cozy']];
const NARROW = [320, 360];
const PHONES = [320, 360, 390];
const STRIP = '.shell__strip .player-progress';

async function choose(page, { language = 'en', design = 'classic', adhd = false }) {
    for (const [setting, data] of [['language', { language }], ['design', { design }], ['adhd-mode', { enabled: adhd }]]) {
        expect((await page.request.put(`/api/me/${setting}`, { data })).ok()).toBeTruthy();
    }
}

async function open(page, path) {
    await page.goto(path);
    await page.locator('h1').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
}

async function resize(page, width) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(() => new Promise((painted) => requestAnimationFrame(() => requestAnimationFrame(painted))));
}

async function sideways(page, paths, look) {
    const found = [];
    for (const path of paths) {
        await open(page, path);
        for (const width of NARROW) {
            await resize(page, width);
            const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
            if (extra > 0) found.push(`${path} at ${width}px ${look}: ${extra}px too wide`);
        }
    }
    return found;
}

async function seedDetails(page) {
    const response = await page.request.post('/api/projects', { data: { name: 'Home improvements and garden', color: 'moss' } });
    expect(response.ok()).toBeTruthy();
    const { id } = await response.json();
    const title = 'Repot the ferns on the balcony';
    const task = await seedTask(page, title, { projectId: id, plan: 'tomorrow', quadrant: 'do_first' });
    const edited = await page.request.patch(`/api/tasks/${task}`, { data: { title, projectId: id, dueOn: parisDay(12), recurrence: { interval: 2, unit: 'week' } } });
    expect(edited.ok()).toBeTruthy();
    expect((await page.request.post(`/api/tasks/${task}/estimate`, { data: { minutes: 60 } })).ok()).toBeTruthy();
    await seedStep(page, task, 'Buy potting soil');
    return id;
}

const captionLines = (page) => page.locator(`${STRIP} .xp-bar__caption`).evaluate((caption) => Math.round(caption.getBoundingClientRect().height / parseFloat(getComputedStyle(caption).lineHeight)));

async function stripFaults(page, where) {
    const faults = (await page.evaluate(measureLayout)).filter(({ element }) => /player-progress|xp-bar|tabular/.test(element));
    const { height } = await page.locator(STRIP).boundingBox();
    const lines = await captionLines(page);
    return [
        ...faults.map((fault) => `${where}: ${fault.kind} ${fault.element} « ${fault.text} » ${fault.detail}`),
        ...(height > 48 ? [`${where}: the strip is ${height}px high`] : []),
        ...(lines > 2 ? [`${where}: the XP caption runs on ${lines} lines`] : []),
    ];
}

test('at 320px in French the strip of a new ADHD account stays within two lines', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await freshAccount(page);
    await choose(page, { language: 'fr', design: 'cozy', adhd: true });
    await open(page, '/inbox');

    await expect(page.locator(`${STRIP} .xp-bar__caption`)).toHaveText('150 XP avant le niveau 2');
    expect(await stripFaults(page, '320px')).toEqual([]);
    const strip = page.locator(STRIP);
    await expect(strip.getByRole('link', { name: '0 mousse sur 48' })).toBeVisible();
    await expect(strip.getByTestId('streak')).toContainText('Nouveau départ aujourd’hui');
});

test('the strip stays readable on every phone, look and mode', async ({ page }) => {
    test.slow();
    await freshAccount(page);
    const found = [];
    for (const [language, design] of LOOKS) {
        for (const adhd of [false, true]) {
            await choose(page, { language, design, adhd });
            await open(page, '/inbox');
            for (const width of PHONES) {
                await resize(page, width);
                found.push(...await stripFaults(page, `${width}px ${language} ${design}${adhd ? ' ADHD' : ''}`));
            }
        }
    }
    expect(found).toEqual([]);
});

const LARGE = { level: 42, xp: 6150, levelStartXp: 6150, nextLevelXp: 6300, dew: 98765, streak: 365, speciesCollected: 48, speciesTotal: 48 };

async function showLargeValues(page) {
    await page.addInitScript((values) => document.addEventListener('readystatechange', () => {
        const preload = document.getElementById('app-preload');
        if (document.readyState !== 'interactive' || !preload) return;
        preload.textContent = preload.textContent.replace(/"(level|xp|levelStartXp|nextLevelXp|dew|streak|speciesCollected|speciesTotal)":\d+/g, (_, key) => `"${key}":${values[key]}`);
    }), LARGE);
    await page.route('**/api/player', async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, json: { ...await response.json(), ...LARGE } });
    });
}

test('the strip holds large values at 320px', async ({ page }) => {
    await freshAccount(page);
    await showLargeValues(page);
    await page.setViewportSize({ width: 320, height: 800 });
    const found = [];
    for (const [language, design] of LOOKS) {
        await choose(page, { language, design, adhd: true });
        await open(page, '/inbox');
        await expect(page.locator(`${STRIP} [data-test="species"]`)).toContainText('48/48');
        found.push(...await stripFaults(page, `${language} ${design}`));
    }
    expect(found).toEqual([]);
});

test('the XP and dew of a completed task show entirely at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await freshAccount(page);
    await choose(page, { language: 'fr', design: 'classic', adhd: true });
    await seedTask(page, 'Water the moss', { quadrant: 'schedule' });
    await showLargeValues(page);
    await page.route('**/api/tasks/*/complete', async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        Object.assign(json.data.dew, { amount: 1068, watering: 1056 });
        Object.assign(json.refreshed?.['/api/player'] ?? {}, LARGE);
        await route.fulfill({ response, json });
    });
    await open(page, '/inbox');

    const completed = written(page, '/complete');
    await page.locator('.shell__main .task-row .drop-check').first().click();
    await completed;
    const burst = page.locator(`${STRIP} .player-progress__burst`).first();
    await expect(burst.getByTestId('dew-burst')).toHaveText('+1 068 gouttes · arrosage');
    for (const part of await burst.locator('span').all()) {
        const { x, width } = await part.boundingBox();
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x + width).toBeLessThanOrEqual(320);
    }
});

for (const [language, design] of LOOKS) {
    test(`no page scrolls sideways on a narrow phone, ${language} ${design}`, async ({ page }) => {
        test.slow();
        await freshAccount(page);
        const project = await seedDetails(page);
        await choose(page, { language, design });
        const look = `${language} ${design}`;
        const found = await sideways(page, [...PAGES, `/projects/${project}`], look);
        await choose(page, { language, design, adhd: true });
        found.push(...await sideways(page, ['/', '/all', '/inbox', `/projects/${project}`], `${look} ADHD`));
        expect(found).toEqual([]);
    });
}

test('the demo greenhouse and tasks fit narrow phones', async ({ page }) => {
    test.slow();
    await authenticate(page, DEMO.account);
    const found = [];
    try {
        for (const [language, design] of LOOKS) {
            await choose(page, { language, design });
            const look = `${language} ${design}`;
            found.push(...await sideways(page, ['/', '/all', '/upcoming', '/done', '/greenhouse'], look));
            await open(page, '/greenhouse');
            for (const width of NARROW) {
                await resize(page, width);
                found.push(...(await page.evaluate(measureLayout)).map((fault) => `/greenhouse at ${width}px ${look}: ${fault.kind} ${fault.element} « ${fault.text} » ${fault.detail}`));
            }
        }
    } finally {
        await choose(page, {});
    }
    expect(found).toEqual([]);
});

const cutOff = (buttons) => buttons.filter((button) => button.scrollWidth > button.clientWidth).map((button) => `“${button.textContent.trim()}” cut off`);

async function focusFaults(page, where) {
    const found = [];
    for (const width of NARROW) {
        await resize(page, width);
        const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (extra > 0) found.push(`${where} at ${width}px: ${extra}px too wide`);
        const buttons = page.locator('.focus button');
        found.push(...[...await buttons.evaluateAll(splitWords), ...await buttons.evaluateAll(cutOff)].map((fault) => `${where} at ${width}px: ${fault}`));
        if (width !== 320) continue;
        for (const button of await page.locator('.focus button').all()) {
            if (await button.isEnabled()) await button.click({ trial: true, timeout: 5000 });
            const height = await touchHeight(page, button);
            if (height < MIN_TOUCH_REM - 0.01) found.push(`${where}: “${await button.textContent()}” is ${height}rem high`);
        }
    }
    return found;
}

const runTimer = (page, taskId, endsIn) => page.evaluate(([id, ms]) => localStorage.setItem('mossydew.focus', JSON.stringify({ taskId: id, minutes: 240, endsAt: Date.now() + ms })), [taskId, endsIn]);

for (const [language, design] of LOOKS) {
    test(`no button of Focus breaks a word on a narrow phone, ${language} ${design}`, async ({ page }) => {
        test.slow();
        await freshAccount(page);
        const plain = await seedTask(page, 'Water the moss');
        const stepped = await seedTask(page, 'Repot the ferns');
        await seedStep(page, stepped, 'Buy potting soil');
        expect((await page.request.post(`/api/tasks/${stepped}/estimate`, { data: { minutes: 240 } })).ok()).toBeTruthy();
        await choose(page, { language, design, adhd: true });
        const found = [];
        for (const [name, id] of [['plain', plain], ['with a step', stepped]]) {
            await open(page, `/focus/${id}`);
            found.push(...await focusFaults(page, `${name}, idle`));
            await resize(page, NARROW[0]);
            await page.locator('.focus__actions button[aria-haspopup]').click();
            await expect(page.getByRole('menu')).toBeInViewport({ ratio: 1 });
            await page.keyboard.press('Escape');
            for (const [state, endsIn] of [['running', 240 * 60_000], ['over', -1000]]) {
                await runTimer(page, id, endsIn);
                await open(page, `/focus/${id}`);
                await expect(page.locator(state === 'over' ? '.focus-timer__over' : '.focus-timer__row')).toBeVisible();
                found.push(...await focusFaults(page, `${name}, timer ${state}`));
            }
            await page.evaluate(() => localStorage.removeItem('mossydew.focus'));
        }
        await open(page, `/focus/${stepped}`);
        await page.locator('.focus__done').click();
        await expect(page.locator('.focus__last')).toBeVisible();
        found.push(...await focusFaults(page, 'last step question'));
        expect(found).toEqual([]);
    });
}

const WORDS = 'Repot every delicate maidenhair fern growing along the northern balcony before winter';
const ADDRESS = 'https://example.org/moss/identification/keys/pleurocarpous/brachythecium';
const LISTS = ['/', '/inbox', '/upcoming', '/all', '/matrix'];

async function seedLongRows(page) {
    const response = await page.request.post('/api/projects', { data: { name: 'Home improvements and garden', color: 'moss' } });
    expect(response.ok()).toBeTruthy();
    const projectId = (await response.json()).id;
    const parent = await seedTask(page, WORDS, { projectId, plan: 'today', quadrant: 'do_first' });
    const step = await seedStep(page, parent, 'Buy potting soil and terracotta saucers');
    expect((await page.request.post(`/api/tasks/${step}/plan`, { data: { when: 'tomorrow' } })).ok()).toBeTruthy();
    await seedTask(page, ADDRESS, { plan: 'today' });
    await seedTask(page, 'Sort the herbarium photographs taken during the autumn walk');
    await seedTask(page, 'Water the moss', { plan: 'tomorrow', quadrant: 'schedule' });
    return `/projects/${projectId}`;
}

function rowFaults({ adhd }) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const found = [];
    const rows = [...document.querySelectorAll('.shell__main .task-row')].filter((row) => !row.classList.contains('task-row--done') && row.checkVisibility());
    for (const row of rows) {
        const title = row.querySelector('.task-row__title');
        const say = (fault) => found.push(`« ${title.textContent.slice(0, 20)} » ${fault}`);
        const { width } = title.getBoundingClientRect();
        if (width < 9 * rem - 0.5) say(`title is ${Math.round(width)}px wide`);
        for (const part of row.querySelectorAll('.task-row__project-name, .task-row__parent')) {
            const box = part.getBoundingClientRect();
            if (box.width < 9 * rem && box.height > parseFloat(getComputedStyle(part).lineHeight) * 1.5) say(`a label is squeezed to ${Math.round(box.width)}px`);
        }
        for (const part of row.querySelectorAll('.task-row__title, .task-row__project-name, .task-row__parent')) {
            for (const node of [...part.childNodes].filter((child) => child.nodeType === Node.TEXT_NODE)) {
                for (const word of node.data.matchAll(/[^\s-]+/g)) {
                    if (word[0].startsWith('https')) continue;
                    const range = document.createRange();
                    range.setStart(node, word.index);
                    range.setEnd(node, word.index + word[0].length);
                    if (new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1) say(`splits « ${word[0]} »`);
                }
            }
        }
        const controls = [...row.querySelectorAll('button')].filter((button) => button !== title && button.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
        const boxes = [title, ...controls].map((control) => [control.getAttribute('aria-label') ?? control.className, control.getBoundingClientRect(), control]);
        for (const [name, box, control] of boxes.slice(1)) {
            if (adhd && (box.width < 2.75 * rem - 0.5 || box.height < 2.75 * rem - 0.5)) say(`${name} is ${Math.round(box.width)}x${Math.round(box.height)}`);
            control.scrollIntoView({ block: 'center' });
            const now = control.getBoundingClientRect();
            if (!control.contains(document.elementFromPoint(now.x + now.width / 2, now.y + now.height / 2))) say(`${name} cannot be tapped`);
        }
        const still = [title, ...controls].map((control) => [control.getAttribute('aria-label') ?? control.className, control.getBoundingClientRect()]);
        still.forEach(([name, a], index) => still.slice(index + 1).forEach(([other, b]) => {
            if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) say(`${name} overlaps ${other}`);
        }));
    }
    return { rows: rows.length, found };
}

for (const [language, design] of LOOKS) {
    test(`task rows stay readable on narrow phones, ${language} ${design}`, async ({ page }) => {
        test.slow();
        await freshAccount(page);
        const project = await seedLongRows(page);
        const found = [];
        for (const adhd of [false, true]) {
            await choose(page, { language, design, adhd });
            for (const path of [...LISTS, project]) {
                await open(page, path);
                await page.locator('.shell__main .task-row').first().waitFor();
                for (const width of NARROW) {
                    await resize(page, width);
                    const result = await page.evaluate(rowFaults, { adhd });
                    expect(result.rows).toBeGreaterThan(0);
                    found.push(...result.found.map((fault) => `${path} ${width}px${adhd ? ' ADHD' : ''}: ${fault}`));
                }
            }
        }
        expect(found).toEqual([]);
    });
}

test('the three bottom buttons of Focus share one line when they fit', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await freshAccount(page);
    const id = await seedTask(page, 'Water the moss');
    await choose(page, { adhd: true });
    await open(page, `/focus/${id}`);
    const bar = page.locator('.focus__actions');
    const boxes = await Promise.all((await bar.getByRole('button').all()).map((button) => button.boundingBox()));
    expect(new Set(boxes.map(({ y, height }) => Math.round(y + height / 2))).size).toBe(1);
    const done = boxes.at(-1);
    const { x, width } = await bar.boundingBox();
    expect(Math.round(done.x + done.width)).toBe(Math.round(x + width));
});

const barBoxes = (page) => Promise.all(['Quitter', 'Pas maintenant', 'Étape faite'].map((name) => page.locator('.focus__actions').getByRole('button', { name }).boundingBox()));

test('the bottom bar of Focus does not move while a step is being saved', async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 844 });
    await freshAccount(page);
    const id = await seedTask(page, 'Repot the ferns');
    await seedStep(page, id, 'Buy potting soil');
    await seedStep(page, id, 'Find a bigger pot');
    await choose(page, { language: 'fr', adhd: true });
    await open(page, `/focus/${id}`);
    const { promise: held, resolve: release } = Promise.withResolvers();
    await page.route('**/api/tasks/*/complete', async (route) => {
        await held;
        await route.continue();
    });
    const before = await barBoxes(page);
    expect(new Set(before.map(({ y }) => y)).size).toBe(1);

    await page.locator('.focus__done').click();
    await expect(page.locator('.focus__done .spinner')).toBeVisible();
    expect(await barBoxes(page)).toEqual(before);
    release();
});

const rowHeights = (page) => page.locator('.shell__main .task-row').evaluateAll((rows) => rows.map((row) => Math.round(row.getBoundingClientRect().height)));

test('select mode keeps the height of every row at 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await freshAccount(page);
    await seedLongRows(page);
    for (const adhd of [false, true]) {
        await choose(page, { language: 'en', adhd });
        await open(page, '/inbox');
        await expect(page.locator('.shell__main .task-row').first()).toBeVisible();
        const before = await rowHeights(page);
        await page.locator('.page-header').getByRole('button', { name: 'Select', exact: true }).click();
        expect(await rowHeights(page), `ADHD ${adhd}`).toEqual(before);
        await page.locator('.page-header').getByRole('button', { name: 'Cancel', exact: true }).click();
        expect(await rowHeights(page), `ADHD ${adhd}`).toEqual(before);
    }
});

const focused = (page) => page.evaluate(() => {
    const element = document.activeElement;
    if (!element?.closest('#main')) return null;
    element.dataset.stop ??= String(document.querySelectorAll('[data-stop]').length);
    return `${element.dataset.stop} ${element.getAttribute('aria-label') ?? element.textContent.trim().slice(0, 30)}`;
});

test('Shift+Tab walks All tasks in the exact reverse of Tab, and rows keep still', async ({ page }) => {
    await freshAccount(page);
    for (const title of ['Alpha', 'Bravo', 'Charlie']) await seedTask(page, title);
    await open(page, '/all');
    const rows = page.locator('.shell__main .task-row');
    await expect(rows).toHaveCount(3);
    const places = () => rows.evaluateAll((all) => all.map((row) => `${row.getBoundingClientRect().top} ${row.getBoundingClientRect().height}`));
    const rest = await places();
    const hidden = rows.first().getByRole('button', { name: /^More actions/ });
    await expect(hidden).toHaveCSS('opacity', '0');
    await rows.nth(1).hover();
    expect(await places()).toEqual(rest);

    await page.locator('#main').focus();
    const forward = [];
    for (let stop = 0; stop < 80; stop += 1) {
        await page.keyboard.press('Tab');
        const here = await focused(page);
        if (!here) break;
        forward.push(here);
        expect(await places()).toEqual(rest);
    }
    expect(forward.filter((stop) => / More actions/.test(stop))).toHaveLength(3);
    await page.locator(`[data-stop="${parseInt(forward.at(-1), 10)}"]`).focus();
    const backward = [forward.at(-1)];
    for (let stop = 1; stop < forward.length; stop += 1) {
        await page.keyboard.press('Shift+Tab');
        backward.push(await focused(page));
    }
    expect(backward).toEqual([...forward].reverse());
});

test('the labels of the tab bar never touch', async ({ page }) => {
    await freshAccount(page);
    for (const [language, design] of LOOKS) {
        await choose(page, { language, design });
        await open(page, '/inbox');
        for (const width of NARROW) {
            await resize(page, width);
            const tabs = await page.locator('.shell__tab').evaluateAll((all) => all.map((tab) => {
                const range = document.createRange();
                range.selectNodeContents([...tab.childNodes].at(-1));
                const rects = [...range.getClientRects()];
                const box = tab.getBoundingClientRect();
                return { left: Math.min(...rects.map((rect) => rect.left)), right: Math.max(...rects.map((rect) => rect.right)), x: box.x, end: box.right, bottom: box.bottom, width: box.width, height: box.height };
            }));
            const where = `${width}px ${language} ${design}`;
            expect(tabs).toHaveLength(5);
            tabs.forEach((tab, index) => {
                if (index) expect(tab.left - tabs[index - 1].right, where).toBeGreaterThanOrEqual(4);
                expect(Math.min(tab.width, tab.height), where).toBeGreaterThanOrEqual(44);
                expect(tab.x, where).toBeGreaterThanOrEqual(0);
                expect(tab.end, where).toBeLessThanOrEqual(width);
                expect(tab.bottom, where).toBeLessThanOrEqual(800);
                expect(tab.left, where).toBeGreaterThanOrEqual(tab.x - 0.5);
                expect(tab.right, where).toBeLessThanOrEqual(tab.end + 0.5);
            });
        }
    }
});

test('the pots table fits every width', async ({ page }) => {
    test.slow();
    await freshAccount(page);
    await page.addInitScript(() => document.addEventListener('readystatechange', () => {
        const preload = document.getElementById('app-preload');
        if (document.readyState === 'interactive' && preload) preload.textContent = '{}';
    }));
    await page.route('**/api/greenhouse', async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        json.pots = [{ number: 1, species: 'thuidium-tamariscinum', rarity: 'very_rare', yield: 25, plantedAt: '2026-09-28T10:00:00+00:00' }, { number: 2, species: null }];
        json.maxPots = 8;
        await route.fulfill({ response, json });
    });
    const found = [];
    for (const [language, design] of LOOKS) {
        await choose(page, { language, design });
        await open(page, '/greenhouse');
        await expect(page.locator('.pots__row')).toHaveCount(3);
        for (const width of [320, 360, 390, 480, 640, 768, 820, 900, 1024, 1032, 1048, 1064, 1100, 1200, 1279, 1280, 1366, 1440]) {
            await resize(page, width);
            const faults = await page.locator('.pots-frame').evaluate((frame) => {
                const screen = document.documentElement.clientWidth;
                const inside = frame.getBoundingClientRect();
                const buttons = [...frame.querySelectorAll('button')].filter((button) => {
                    const box = button.getBoundingClientRect();
                    return box.right > Math.min(screen, inside.right) + 0.5 || box.left < inside.left - 0.5 || button.scrollWidth > button.clientWidth + 1;
                });
                const main = document.querySelector('.shell__main');
                return [
                    ...(main.scrollWidth > main.clientWidth ? [`main ${main.scrollWidth - main.clientWidth}px wide`] : []),
                    ...(document.documentElement.scrollWidth > screen ? [`page ${document.documentElement.scrollWidth - screen}px wide`] : []),
                    ...(frame.querySelector('table').getBoundingClientRect().width > inside.width + 0.5 ? [`table ${Math.round(frame.querySelector('table').getBoundingClientRect().width - inside.width)}px wide in ${Math.round(inside.width)}`] : []),
                    ...buttons.map((button) => `cut ${button.textContent.trim() || button.getAttribute('aria-label')}`),
                ];
            });
            found.push(...faults.map((fault) => `${width}px ${language} ${design}: ${fault}`));
        }
    }
    expect(found).toEqual([]);
});

test('long dense titles of ADHD mode stay inside their rows on wide screens', async ({ page }) => {
    await freshAccount(page);
    await choose(page, { adhd: true });
    await seedTask(page, `${WORDS} ${WORDS}`);
    await seedTask(page, ADDRESS);
    await open(page, '/all');
    const rows = page.locator('.shell__main .task-row');
    await expect(rows).toHaveCount(2);
    for (const width of [600, 820, 1440]) {
        await resize(page, width);
        const overflows = await rows.evaluateAll((all) => all.map((row) => row.querySelector('.task-row__title').getBoundingClientRect().right - row.querySelector('.task-row__actions').getBoundingClientRect().left));
        for (const overflow of overflows) expect(overflow, `${width}px`).toBeLessThanOrEqual(0.5);
        expect(await page.locator('.shell__main').evaluate((main) => main.scrollWidth - main.clientWidth), `${width}px`).toBe(0);
    }
});

test.describe('on a touch phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('closing the Plan menu of a row behind the selection bar does not scroll', async ({ page }) => {
        await freshAccount(page);
        for (let index = 0; index < 12; index += 1) await seedTask(page, `Fern ${index}`);
        await open(page, '/inbox');
        const rows = page.locator('.shell__main .task-row');
        await expect(rows).toHaveCount(12);
        await rows.first().locator('.task-row__title').click({ modifiers: ['ControlOrMeta'] });
        const bar = page.locator('.bulk-bar');
        await expect(bar).toBeVisible();
        const plan = rows.nth(8).locator('.task-row__actions button').nth(1);
        const top = (await bar.boundingBox()).y;
        await plan.evaluate((button, barTop) => window.scrollBy(0, button.getBoundingClientRect().bottom - barTop - 8), top);
        const before = await page.evaluate(() => window.scrollY);
        const box = await plan.boundingBox();
        expect(box.y + box.height).toBeGreaterThan(top);
        await page.touchscreen.tap(box.x + box.width / 2, box.y + 3);
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toBeHidden();
        await expect(plan).toBeFocused();
        expect(await page.evaluate(() => window.scrollY)).toBe(before);
    });

    test('Select from a row menu leaves the focused selector above the selection bar in ADHD mode', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await freshAccount(page);
        await choose(page, { language: 'fr', design: 'cozy', adhd: true });
        for (let index = 0; index < 12; index += 1) await seedTask(page, `Fern ${index}`);
        await open(page, '/inbox');
        const rows = page.locator('.shell__main .task-row');
        await expect(rows).toHaveCount(12);
        const more = rows.nth(8).locator('.task-menu__trigger');
        await more.evaluate((button) => window.scrollBy(0, button.getBoundingClientRect().bottom - 440));
        await more.focus();
        await page.keyboard.press('Enter');
        await page.getByRole('menuitem', { name: /^Sélectionner/ }).focus();
        await page.keyboard.press('Enter');
        const selector = rows.nth(8).locator('.task-row__selector');
        await expect(selector).toBeFocused();
        const bar = page.locator('.bulk-bar');
        await expect.poll(async () => {
            const box = await selector.boundingBox();
            return box.y + box.height - (await bar.boundingBox()).y;
        }).toBeLessThanOrEqual(0);
    });
});
