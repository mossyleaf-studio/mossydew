import { expect, test } from './support/test.js';
import { authenticate, DEMO, signInFast, unique, written } from './support/session.js';
import { parisDay, seedStep, seedTask } from './support/adhd.js';
import { measureLayout } from './support/measure.js';

const PAGES = ['/', '/upcoming', '/all', '/inbox', '/inbox/sort', '/matrix', '/done', '/projects', '/herbarium', '/greenhouse', '/mysteries', '/achievements', '/friends', '/stats', '/settings', '/credits'];
const LOOKS = [['en', 'classic'], ['en', 'cozy'], ['fr', 'classic'], ['fr', 'cozy']];
const NARROW = [320, 360];
const PHONES = [320, 360, 390];
const STRIP = '.shell__strip .player-progress';

async function choose(page, { language = 'en', design = 'classic', adhd = false }) {
    for (const [setting, data] of [['language', { language }], ['design', { design }], ['adhd-mode', { enabled: adhd }]]) {
        expect((await page.request.put(`/api/me/${setting}`, { data })).ok()).toBeTruthy();
    }
}

async function newAccount(page) {
    const account = unique('narrow').replace(' ', '-');
    await signInFast(page, account, { email: `${account}@mossyleaf.test`, name: 'Ada' });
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
    const task = await seedTask(page, 'Repot the ferns on the balcony', {
        projectId: id, plan: 'tomorrow', quadrant: 'do_first', dueOn: parisDay(12), estimateMinutes: 90,
        recurrence: { interval: 2, unit: 'week' },
    });
    await seedStep(page, task, 'Buy potting soil');
    return id;
}

const captionLines = (page) => page.locator(`${STRIP} .xp-bar__caption`).evaluate((caption) => Math.round(caption.getBoundingClientRect().height / parseFloat(getComputedStyle(caption).lineHeight)));

async function stripFaults(page, where) {
    const faults = (await page.evaluate(measureLayout)).filter(({ element }) => /player-progress|xp-bar/.test(element));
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
    await newAccount(page);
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
    await newAccount(page);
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

test('the strip holds large values at 320px', async ({ page }) => {
    const large = { level: 42, xp: 6150, levelStartXp: 6150, nextLevelXp: 6300, dew: 98765, streak: 365, speciesCollected: 48, speciesTotal: 48 };
    await newAccount(page);
    await page.addInitScript((values) => document.addEventListener('readystatechange', () => {
        const preload = document.getElementById('app-preload');
        if (document.readyState !== 'interactive' || !preload) return;
        preload.textContent = preload.textContent.replace(/"(level|xp|levelStartXp|nextLevelXp|dew|streak|speciesCollected|speciesTotal)":\d+/g, (_, key) => `"${key}":${values[key]}`);
    }), large);
    await page.route('**/api/player', async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, json: { ...await response.json(), ...large } });
    });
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
    await newAccount(page);
    await choose(page, { language: 'fr', design: 'cozy', adhd: true });
    await seedTask(page, 'Water the moss', { quadrant: 'schedule' });
    await open(page, '/inbox');

    const completed = written(page, '/complete');
    await page.locator('.shell__main .task-row .drop-check').first().click();
    await completed;
    const burst = page.locator(`${STRIP} .player-progress__burst`).first();
    await expect(burst.getByTestId('dew-burst')).toBeVisible();
    for (const part of await burst.locator('span').all()) {
        const { x, width } = await part.boundingBox();
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x + width).toBeLessThanOrEqual(320);
    }
});

for (const [language, design] of LOOKS) {
    test(`no page scrolls sideways on a narrow phone, ${language} ${design}`, async ({ page }) => {
        test.slow();
        await newAccount(page);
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
