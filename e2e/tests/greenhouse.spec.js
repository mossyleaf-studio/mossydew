import { expect, test } from './support/test.js';
import { row, signInFast, unique } from './support/session.js';
import { freshAccount } from './support/adhd.js';
import { choose } from './support/rows.js';

const railDew = (page) => page.locator('.shell__rail [data-test=dew] .tabular');

async function createPlantTask(page, title) {
    const created = await page.request.post('/api/tasks', { data: { title, plan: 'today', quadrant: 'schedule' } });
    expect(created.ok()).toBeTruthy();
    return (await created.json()).id;
}

test('completed tasks feed a greenhouse whose mosses raise every task reward', async ({ page }) => {
    const account = unique('greenhouse').replace(' ', '-');
    await signInFast(page, account, { email: `${account}@mossyleaf.test`, name: 'Gardener' });
    await expect(railDew(page)).toHaveText('0');

    for (const title of ['Sow the basil', 'Prune the ferns', 'Repot the cactus', 'Mulch the beds', 'Water the moss', 'Rake the leaves'].map(unique)) {
        const id = await createPlantTask(page, title);
        expect((await page.request.post(`/api/tasks/${id}/complete`)).ok()).toBeTruthy();
    }
    await page.request.post('/api/achievements/seen');

    await page.goto('/greenhouse');
    await expect(page.getByRole('heading', { level: 1, name: 'Greenhouse' })).toBeVisible();
    await expect(page.getByTestId('dew-balance')).toHaveText('72');
    await expect(railDew(page)).toHaveText('72');
    await expect(page.getByTestId('yield')).toHaveText('0 / task');
    await expect(page.getByTestId('yield-formula')).toHaveText('No moss potted: empty pots yield nothing');
    await expect(page.getByTestId('watering')).toHaveText('× 2');
    await expect(page.locator('.resources')).toContainText('2 + rain barrel level 0');
    await expect(page.getByTestId('dew-source-schedule')).toContainText('yield 0: pot a moss to get a bonus');
    await expect(page.getByTestId('expedition-formula')).toHaveText('150 + 40 × 0 + 8 × 0² = 150, before your first field trip');
    await expect(page.getByTestId('dew-source-schedule')).toContainText('12');
    await expect(page.getByTestId('dew-source-eliminate')).toContainText('1');
    await expect(page.getByTestId('expedition')).toBeDisabled();
    await expect(page.locator('.expedition')).toContainText('78 dew short');

    await page.getByTestId('pot-1').getByRole('button', { name: 'Plant a moss' }).click();
    const dialog = page.getByRole('dialog', { name: 'Plant a moss in pot 1' });
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-test^=plant-]').first().click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('pot-1')).not.toContainText('Empty pot');
    await expect(page.getByTestId('pot-1').getByRole('button', { name: 'Change' })).toBeFocused();
    await expect(page.getByTestId('yield')).not.toHaveText('0 / task');
    await expect(page.getByTestId('dew-source-schedule')).toContainText('watering');
    await expect(page.getByTestId('yield-formula')).toHaveText(/^Potted mosses: \d+$/);
    await expect(page.getByTestId('dew-source-schedule')).toContainText(/yield \d+ × 2 = \d+/);

    await page.getByTestId('pot-2').getByRole('button', { name: 'Plant a moss' }).click();
    const second = page.getByRole('dialog', { name: 'Plant a moss in pot 2' });
    await expect(second.locator('[data-test^=plant-]').first()).toBeDisabled();
    await expect(second.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pot-2').getByRole('button', { name: 'Plant a moss' })).toBeFocused();

    const title = unique('Plan the seedlings');
    await createPlantTask(page, title);
    await page.goto('/');
    await row(page, title).getByRole('checkbox', { name: `Complete “${title}”` }).click();
    await expect(page.locator('.shell__rail [data-test=dew-burst]').first()).toContainText(/\+\d+ dew · watered/);
    await expect.poll(async () => Number((await railDew(page).textContent()).replace(/\D/g, ''))).toBeGreaterThanOrEqual(88);

    await page.request.post('/api/achievements/seen');
    await page.goto('/greenhouse');
    const before = Number((await page.getByTestId('dew-balance').textContent()).replace(/\D/g, ''));
    await page.getByTestId('facility-glasshouse').getByRole('button', { name: 'Upgrade the Glasshouse to level 2' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Upgrade the Glasshouse to level 2?' });
    await confirm.getByRole('button', { name: 'Upgrade for 80 dew' }).click();
    await expect(page.getByTestId('dew-balance')).toHaveText(String(before - 80));
    await expect(page.getByTestId('facility-glasshouse')).toContainText('2 / 11');
    await expect(page.getByTestId('pot-3')).toContainText('Empty pot');
    await expect(page.locator('[data-test=facility-glasshouse] :focus')).toHaveCount(1);

    await page.getByTestId('pot-1').getByRole('button', { name: /^Unplant / }).click();
    await expect(page.getByTestId('pot-1')).toContainText('Empty pot');
    await expect(page.getByTestId('pot-1').getByRole('button', { name: 'Plant a moss' })).toBeFocused();
    await expect(page.getByTestId('yield')).toHaveText('0 / task');

    while ((await (await page.request.get('/api/greenhouse')).json()).dew < 150) {
        const id = await createPlantTask(page, unique('Weed the path'));
        expect((await page.request.post(`/api/tasks/${id}/complete`)).ok()).toBeTruthy();
    }
    await page.request.post('/api/achievements/seen');
    await page.reload();
    await page.getByTestId('expedition').click();
    const reveal = page.getByRole('dialog', { name: 'Back from the field' });
    await expect(reveal).toBeVisible();
    await reveal.getByRole('button', { name: 'Continue' }).click();
    await expect(reveal).toBeHidden();
    const fieldTrip = page.getByRole('dialog', { name: 'New achievement' });
    await expect(fieldTrip).toContainText('Field trip');
    await page.keyboard.press('Escape');
    await expect(fieldTrip).toBeHidden();
    await expect(page.locator('.expedition:focus, .expedition :focus')).toHaveCount(1);
});

async function launchHeldAndOpenHerbarium(page) {
    await freshAccount(page);
    for (let task = 0; task < 13; task++) {
        const id = await createPlantTask(page, `Sow ${task}`);
        expect((await page.request.post(`/api/tasks/${id}/complete`)).ok()).toBeTruthy();
    }
    await page.request.post('/api/achievements/seen');
    const before = (await (await page.request.get('/api/herbarium')).json()).specimens.length;
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await page.route('**/api/greenhouse/expeditions', async (route) => {
        await gate;
        await route.continue();
    });
    await page.goto('/greenhouse');

    const sent = page.waitForRequest('**/api/greenhouse/expeditions');
    await page.getByTestId('expedition').click();
    await sent;
    const loaded = page.waitForResponse((response) => response.url().endsWith('/api/herbarium'));
    await page.getByRole('link', { name: 'Herbarium', exact: true }).click();
    await loaded;
    const cards = page.getByTestId('species-card');
    await expect(cards).toHaveCount(before);
    return { before, cards, release };
}

test('a moss found after the player left the greenhouse shows in the open herbarium, without the dialog', async ({ page }) => {
    const { before, cards, release } = await launchHeldAndOpenHerbarium(page);
    release();

    await expect(cards).toHaveCount(before + 1);
    await expect(cards.first()).toContainText(`No. ${before + 1}`);
    const { specimens, total } = await (await page.request.get('/api/herbarium')).json();
    await expect(page.locator('.shell__main')).toContainText(`${specimens.length} of ${total} mosses`);
    await expect(page.locator('.shell__main')).toContainText(`${total - specimens.length} mosses left to find`);
    await expect(page.locator('.shell__rail [data-test=species]')).toContainText(`${before + 1} of ${total}`);
    await expect(page.getByRole('dialog', { name: 'New achievement' })).toContainText('Field trip');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.locator('.shell__rail a[href="/greenhouse"]').first().click();
    await expect(page.getByTestId('expedition')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a player back on the greenhouse before the expedition is answered gets no dialog about the moss', async ({ page }) => {
    const { before, release } = await launchHeldAndOpenHerbarium(page);
    await page.locator('.shell__rail a[href="/greenhouse"]').first().click();
    await expect(page.getByTestId('expedition')).toBeVisible();
    release();

    await expect(page.locator('.shell__rail [data-test=species]')).toContainText(`${before + 1} of`);
    await expect(page.getByRole('dialog', { name: 'New achievement' })).toContainText('Field trip');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

const UPGRADES = {
    en: {
        sentence: 'Levels never drop, so this cannot be undone.',
        glasshouse: ['Upgrade the Glasshouse to level 2', '80 dew spent · 1 more pot', 'Upgrade for 80 dew'],
        misters: ['Upgrade the Misters to level 1', '100 dew spent · yield raised to +10%', 'Upgrade for 100 dew'],
        rain_barrel: ['Upgrade the Rain barrel to level 1', '2,700 dew spent · watering raised to × 3', 'Upgrade for 2,700 dew'],
        question: (title) => `${title}?`,
    },
    fr: {
        sentence: 'Un niveau ne redescend jamais : impossible d’annuler.',
        glasshouse: ['Passer la verrière au niveau 2', '80 gouttes dépensées · 1 pot de plus', 'Améliorer pour 80 gouttes'],
        misters: ['Passer les brumisateurs au niveau 1', '100 gouttes dépensées · rendement porté à +10 %', 'Améliorer pour 100 gouttes'],
        rain_barrel: ['Passer le récupérateur d’eau de pluie au niveau 1', '2 700 gouttes dépensées · arrosage porté à × 3', 'Améliorer pour 2 700 gouttes'],
        question: (title) => `${title} ?`,
    },
};

for (const [language, texts] of Object.entries(UPGRADES)) {
    test(`an upgrade says what it costs and what it brings, ${language}`, async ({ page }) => {
        await freshAccount(page);
        await choose(page, { language });
        await page.route('**/api/greenhouse', async (route) => {
            const response = await route.fetch();
            const greenhouse = await response.json();
            greenhouse.dew = 100000;
            greenhouse.facilities.find((facility) => facility.id === 'rain_barrel').cost = 2700;
            await route.fulfill({ response, json: greenhouse });
        });
        await page.goto('/');
        await page.locator('.shell__rail a[href="/greenhouse"]').first().click();

        const confirm = page.getByRole('alertdialog');
        for (const id of ['glasshouse', 'misters', 'rain_barrel']) {
            const [title, consequence, action] = texts[id];
            await page.getByTestId(`facility-${id}`).getByRole('button', { name: title, exact: true }).click();
            await expect(confirm).toHaveAccessibleName(texts.question(title));
            await expect(confirm.locator('.modal__consequence')).toHaveText(consequence);
            await expect(confirm.locator('.modal__question')).toHaveText(texts.sentence);
            await expect(confirm.getByRole('button').last()).toHaveText(action);
            await expect(confirm.getByRole('button').last()).toHaveClass(/button--primary/);
            await confirm.getByRole('button').first().click();
            await expect(confirm).toHaveCount(0);
        }
    });
}

test('an upgrade confirmed after the same one was bought elsewhere spends nothing and shows the present greenhouse', async ({ page }) => {
    await freshAccount(page);
    for (let task = 0; task < 20; task++) {
        const id = await createPlantTask(page, `Sow ${task}`);
        expect((await page.request.post(`/api/tasks/${id}/complete`)).ok()).toBeTruthy();
    }
    await page.request.post('/api/achievements/seen');
    await page.goto('/greenhouse');
    await expect(page.getByTestId('dew-balance')).toHaveText('240');

    const glasshouse = page.getByTestId('facility-glasshouse');
    const confirm = page.getByRole('alertdialog');
    await glasshouse.getByRole('button', { name: 'Upgrade the Glasshouse to level 2' }).press('Enter');
    await expect(confirm).toBeVisible();
    expect((await page.request.post('/api/greenhouse/facilities/glasshouse/upgrade', { data: { level: 2 } })).ok()).toBeTruthy();
    const refreshed = page.waitForResponse((response) => response.url().endsWith('/api/greenhouse'));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await refreshed;
    await expect(page.getByTestId('dew-balance')).toHaveText('160');
    await expect(confirm).toHaveAccessibleName('Upgrade the Glasshouse to level 2?');
    expect((await page.request.post('/api/greenhouse/facilities/misters/upgrade', { data: { level: 1 } })).ok()).toBeTruthy();

    await confirm.getByRole('button', { name: 'Upgrade for 80 dew' }).press('Enter');

    await expect(page.getByTestId('toast').getByText('Your greenhouse changed, so nothing was spent.')).toBeVisible();
    await expect(railDew(page)).toHaveText('60');
    await expect(page.getByTestId('dew-balance')).toHaveText('60');
    await expect(page.getByTestId('facility-misters')).toContainText('1 / 10');
    await expect(glasshouse.locator('.facilities__name')).toBeFocused();
});
