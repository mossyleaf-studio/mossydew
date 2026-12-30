import { expect, test } from './support/test.js';
import { signInWithAccount, unique } from './support/session.js';

const base = process.env.BASE_URL ?? 'http://php-e2e';
const origins = [8001, 8002, 8003, 8004].map((port) => `${base}:${port}`);

test.use({ channel: 'chromium', launchOptions: { args: [`--unsafely-treat-insecure-origin-as-secure=${origins.join(',')}`] } });

const KEPT = { 'mossydew.sound': 'on', 'mossydew.projectsFolded': 'on' };

const account = () => {
    const name = unique('moss').replace(' ', '-');
    return { name, email: `${name}@mossyleaf.test`, title: `Task of ${name}` };
};

async function signInAs(page, { name, email }) {
    await page.goto('/login');
    await signInWithAccount(page, name, { email, name: 'Fern' });
    await page.waitForURL('/');
}

async function openPages(page, who) {
    await signInAs(page, who);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    const created = await page.request.post('/api/tasks', { data: { title: who.title } });
    expect(created.ok()).toBeTruthy();
    await page.goto('/');
    await page.goto('/inbox');
    await expect(page.getByText(who.title)).toBeVisible();
    await expect.poll(() => cached(page)).toContain(who.email);
}

const cached = (page) => page.evaluate(async () => {
    const bodies = [];
    for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) bodies.push(await (await cache.match(request)).text());
    }
    return bodies.join('\n');
});

async function expectNothingCached(page, who) {
    await page.goto('/robots.txt');
    const bodies = await cached(page);
    expect(bodies).not.toContain(who.email);
    expect(bodies).not.toContain(who.title);
}

async function store(page) {
    await page.evaluate((kept) => {
        const today = new Date().toISOString().slice(0, 10);
        const entries = {
            ...kept,
            'mossydew.focus': JSON.stringify({ taskId: 'kept-task', minutes: 25, endsAt: Date.now() + 20 * 60000 }),
            'mossydew.collapsed': JSON.stringify(['kept-task']),
            'mossydew.nextUp': JSON.stringify({ date: today, id: 'kept-task' }),
            'mossydew.dayBudget': today,
        };
        Object.entries(entries).forEach(([key, value]) => localStorage.setItem(key, value));
    }, KEPT);
}

const stored = (page) => page.evaluate(() => Object.fromEntries(
    Object.entries(localStorage).filter(([key]) => key.startsWith('mossydew.') && key !== 'mossydew.owner'),
));

async function pressSignOut(page) {
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Sign out' }).click();
}

test('signing out leaves nothing of the account on the device', async ({ page, context }) => {
    const who = account();
    await openPages(page, who);
    await store(page);

    await pressSignOut(page);
    await expect(page.locator('input[name="username"]')).toBeVisible();

    await context.setOffline(true);
    await expect(page.goto('/inbox')).rejects.toThrow();
    await context.setOffline(false);
    await expectNothingCached(page, who);
    expect(await stored(page)).toEqual(KEPT);

    await signInAs(page, who);
    await page.goto('/inbox');
    await expect.poll(() => cached(page)).toContain(who.title);
    await context.setOffline(true);
    await page.goto('/inbox');
    await expect(page.getByText(who.title)).toBeVisible();
});

test('going back after signing out shows nothing of the account', async ({ page }) => {
    const who = account();
    await openPages(page, who);
    await pressSignOut(page);
    await expect(page.locator('input[name="username"]')).toBeVisible();

    await page.goBack();

    await expect(page.getByText(who.email)).toHaveCount(0);
    await expect(page.getByText(who.title)).toHaveCount(0);
});

test('signing out while offline still clears the device', async ({ page, context }) => {
    const who = account();
    await openPages(page, who);
    await store(page);
    await page.goto('/settings');
    await context.setOffline(true);

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page.locator('.settings__account')).toHaveCount(0);

    await context.setOffline(false);
    await context.clearCookies();
    await expectNothingCached(page, who);
    expect(await stored(page)).toEqual(KEPT);
});

test('a session that ended on its own drops the pages, and only another account loses the rest', async ({ page, context }) => {
    const first = account();
    await openPages(page, first);
    await store(page);
    const before = await stored(page);

    await context.clearCookies();
    await page.goto('/');
    await expect(page.locator('input[name="username"]')).toBeVisible();
    await expectNothingCached(page, first);

    await context.clearCookies();
    await signInAs(page, first);
    expect(await stored(page)).toEqual(before);

    await page.goto('about:blank');
    await context.clearCookies();
    await signInAs(page, account());
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    expect(await stored(page)).toEqual(KEPT);
    await expectNothingCached(page, first);
});
