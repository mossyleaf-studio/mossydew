import { expect, test } from './support/test.js';
import { seedTask } from './support/adhd.js';
import { row, signInFast, unique } from './support/session.js';

const NOON_ON_NEW_YEARS_EVE = '2026-12-31T12:00:00Z';

async function gardenerInParis(page, name) {
    await page.clock.install({ time: NOON_ON_NEW_YEARS_EVE });
    const account = unique(name.toLowerCase()).replace(' ', '-');
    await signInFast(page, account, { email: `${account}@mossyleaf.test`, name });
    expect((await page.request.patch('/api/me/settings', { data: { timezone: 'Europe/Paris' } })).ok()).toBeTruthy();
    await page.goto('/settings');
}

async function chooseKiritimati(page) {
    await page.getByRole('combobox').filter({ hasText: 'Europe/Paris' }).click();
    await page.getByRole('option', { name: 'Pacific/Kiritimati' }).click();
}

async function expectToday(page) {
    const today = page.locator('[data-today]');
    await expect(page.locator('.calendar__heading')).toHaveText('January 2027');
    await expect(today).toHaveCount(1);
    await expect(today).toHaveAttribute('data-value', '2027-01-01');
}

test('the day follows a time zone saved in Settings, and only a saved one', async ({ page }) => {
    await gardenerInParis(page, 'Ada');
    const due = unique('Prune the moss');
    const undated = unique('Mist the ferns');
    await seedTask(page, due, { dueOn: '2027-01-01' });
    await seedTask(page, undated);

    await page.route('**/api/me/settings', (route) => route.abort());
    await chooseKiritimati(page);
    await expect(page.getByTestId('toast').filter({ hasText: 'The server could not be reached. Check your connection and try again.' })).toBeVisible();
    await expect(page.getByRole('combobox').filter({ hasText: 'Europe/Paris' })).toBeVisible();

    await page.unroute('**/api/me/settings');
    await chooseKiritimati(page);
    await expect(page.getByTestId('toast').filter({ hasText: 'Time zone saved.' })).toBeVisible();
    await page.locator('.shell__rail').getByRole('link', { name: /^Inbox/ }).click();
    await expect(row(page, due)).toContainText('Due Today');

    await row(page, undated).getByRole('button', { name: 'Plan' }).click();
    await page.getByRole('button', { name: /^Pick a date/ }).click();
    await expectToday(page);
    await expect(page.locator('[data-today]')).toBeFocused();
    await page.keyboard.press('Escape');

    await row(page, undated).getByRole('button', { name: `More actions for “${undated}”` }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await page.getByRole('dialog', { name: 'Edit task' }).getByRole('button', { name: 'Open the calendar' }).click();
    await expectToday(page);
});

test('a new goal ends 14 days after today in the saved time zone', async ({ page, browser }) => {
    await gardenerInParis(page, 'Fern');
    await chooseKiritimati(page);
    await expect(page.getByTestId('toast').filter({ hasText: 'Time zone saved.' })).toBeVisible();

    await page.goto('/friends');
    await page.getByRole('button', { name: 'Create an invitation link' }).click();
    const link = await page.locator('.friends__invite code').textContent();
    const ivy = await (await browser.newContext()).newPage();
    const account = unique('ivy').replace(' ', '-');
    await signInFast(ivy, account, { email: `${account}@mossyleaf.test`, name: 'Ivy' });
    await ivy.goto(link);
    await ivy.getByRole('button', { name: 'Accept' }).click();
    await ivy.waitForURL('/friends');

    await page.reload();
    await page.getByRole('button', { name: 'New goal' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Open the calendar' }).click();
    await expect(page.locator('[data-selected]')).toHaveAttribute('data-value', '2027-01-15');
});

const offered = async (page) => {
    await page.getByRole('combobox').first().click();
    const names = await page.getByRole('option').allTextContents();
    await page.keyboard.press('Escape');
    return names.map((name) => name.trim().replaceAll(' ', '_'));
};

test('every offered zone is saved, old names and UTC included', async ({ page }) => {
    await gardenerInParis(page, 'Moss');
    const zones = await offered(page);
    expect(zones).toEqual([...new Set(zones)].sort());
    expect(zones).toEqual(expect.arrayContaining(['UTC', 'Europe/Paris', 'Asia/Calcutta', 'Europe/Kiev', 'America/Buenos_Aires']));

    const refused = [];
    for (const timezone of zones) {
        const response = await page.request.patch('/api/me/settings', { data: { timezone } });
        if (!response.ok()) refused.push(timezone);
    }
    expect(refused).toEqual([]);
});

test('an old name chosen on a narrow screen with the keyboard stays selected', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await gardenerInParis(page, 'Sage');
    const field = page.getByRole('combobox').first();
    for (const zone of ['Asia/Calcutta', 'Europe/Kiev', 'America/Argentina/Rio Gallegos', 'America/Buenos Aires', 'UTC']) {
        await field.focus();
        await page.keyboard.press('Enter');
        const option = page.getByRole('option', { name: zone, exact: true });
        await expect(page.getByRole('option', { selected: true })).toBeFocused();
        await option.focus();
        await page.keyboard.press('Enter');
        await expect(field).toHaveText(zone);
        await expect(page.getByTestId('toast').filter({ hasText: 'Time zone saved.' }).last()).toBeVisible();
        await page.reload();
        await expect(field).toHaveText(zone);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    }
});

test('the account zone shows as selected when the browser does not list or read it', async ({ page }) => {
    await page.addInitScript(() => {
        const Native = Intl.DateTimeFormat;
        Intl.DateTimeFormat = function (locales, options) {
            if (options?.timeZone === 'Europe/Kyiv') throw new RangeError('unknown time zone');
            return new Native(locales, options);
        };
    });
    await gardenerInParis(page, 'Ivy');
    for (const timezone of ['Asia/Kolkata', 'Europe/Kyiv', 'UTC']) {
        expect((await page.request.patch('/api/me/settings', { data: { timezone } })).ok()).toBeTruthy();
        await page.reload();
        await expect(page.getByRole('combobox').first()).toHaveText(timezone);
        expect(await offered(page)).toContain(timezone);
    }
});

test('Settings opens without an error when the session has no zone', async ({ page }) => {
    await gardenerInParis(page, 'Bryum');
    await page.addInitScript(() => {
        const parse = JSON.parse;
        JSON.parse = (text, reviver) => {
            const value = parse(text, reviver);
            if (value?.email) delete value.settings.timezone;
            return value;
        };
    });
    await page.reload();
    await expect(page.getByRole('combobox').first()).toBeVisible();
    expect(await offered(page)).toContain('UTC');
});
