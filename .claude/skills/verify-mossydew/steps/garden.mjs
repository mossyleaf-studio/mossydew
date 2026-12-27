export default async ({ page, expect, shot, sql, base, rail, main, go, row, heading, nav, step }) => {
    const dew = () => Number(sql(`select g.dew from greenhouse g join app_user u on u.id = g.owner_id where u.account_id = 'demo'`));
    const earnDew = async (title) => {
        await go('/');
        await Promise.all([
            page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/complete')),
            row(title).getByRole('checkbox', { name: `Complete “${title}”` }).click(),
        ]);
        await expect(row(title).getByRole('checkbox', { name: /^Reopen/ })).toBeVisible();
        await expect(rail.locator('[data-test=dew] .tabular')).toHaveText(String(dew()));
    };

    await step('greenhouse-page', async () => {
        await go('/greenhouse');
        await heading('Greenhouse');
        for (const id of ['dew-balance', 'yield', 'watering', 'expedition', 'yield-formula', 'expedition-formula']) await expect(page.getByTestId(id)).toBeVisible();
        await expect(page.getByTestId('pot-1')).toContainText('Common Haircap Moss');
        await expect(page.getByTestId('pot-2')).toContainText('Empty pot');
        await expect(main.getByText('Opens at glasshouse level 2')).toBeVisible();
        for (const name of ['Glasshouse', 'Misters', 'Rain barrel']) await expect(page.getByTestId(`facility-${name === 'Rain barrel' ? 'rain_barrel' : name.toLowerCase()}`)).toBeVisible();
        await expect(page.getByTestId('dew-source-schedule')).toBeVisible();
        await expect(main.getByText('Where dew comes from')).toBeVisible();
        await expect(page.getByTestId('expedition')).toBeDisabled();
        await expect(main.locator('.expedition')).toContainText('dew short');
    });
    await step('greenhouse-change-and-plant-dialogs', async () => {
        await go('/greenhouse');
        await page.getByTestId('pot-1').getByRole('button', { name: 'Change' }).click();
        await expect(page.getByRole('dialog', { name: 'Plant a moss in pot 1' })).toBeVisible();
        await expect(page.getByRole('dialog').locator('[data-test^=plant-]').first()).toBeVisible();
        await page.keyboard.press('Escape');
        await page.getByTestId('pot-2').getByRole('button', { name: 'Plant a moss' }).click();
        await expect(page.getByRole('dialog', { name: 'Plant a moss in pot 2' })).toBeVisible();
        await page.keyboard.press('Escape');
    });
    await step('herbarium-page', async () => {
        await go('/herbarium');
        await heading('Herbarium');
        await expect(page.getByTestId('species-card')).toHaveCount(1);
        await expect(main.getByText(/No\. \d+/)).toBeVisible();
        await expect(main.getByText(/Collected /)).toBeVisible();
        await expect(main.getByText(/Photo: /)).toBeVisible();
        await expect(main.getByText('47 mosses left to find')).toBeVisible();
        await expect(main.locator('.herbarium__slot')).toHaveCount(47);
        await expect(main.getByText(/Rarity follows how often/)).toBeVisible();
        await go('/');
        await rail.locator('[data-test=species]').click();
        await expect(page).toHaveURL(`${base}/herbarium`);
    });
    await step('dew-for-one-task', async () => {
        await earnDew('Stretching, 15 minutes');
        expect(dew()).toBeGreaterThanOrEqual(80);
        expect(dew()).toBeLessThan(100);
    });
    await step('greenhouse-upgrade-confirm-cancel', async () => {
        await go('/greenhouse');
        await page.getByTestId('facility-glasshouse').getByRole('button', { name: 'Upgrade the Glasshouse to level 2' }).click();
        const confirm = page.getByRole('alertdialog');
        await expect(confirm).toContainText('Levels never drop');
        await confirm.getByRole('button', { name: 'Cancel' }).click();
        await expect(page.getByTestId('facility-misters').getByRole('button', { name: /Upgrade the Misters/ })).toBeDisabled();
    });
    await step('greenhouse-upgrade', async () => {
        await earnDew('Water the ferns');
        await nav('Garden').click();
        await heading('Greenhouse');
        const gained = dew();
        await expect(page.getByTestId('dew-balance')).toHaveText(String(gained));
        await expect(main.getByText('Opens at glasshouse level 2')).toBeVisible();
        await shot('garden-before-upgrade');
        await page.getByTestId('facility-glasshouse').getByRole('button', { name: 'Upgrade the Glasshouse to level 2' }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Upgrade for 80 dew', exact: true }).click();
        await expect(page.getByTestId('facility-glasshouse')).toContainText('2 / 11');
        await expect(page.getByTestId('pot-3')).toContainText('Empty pot');
        await expect(page.getByTestId('dew-balance')).toHaveText(String(gained - 80));
        const stored = sql(`select g.facilities_glasshouse, g.dew from greenhouse g join app_user u on u.id = g.owner_id where u.account_id = 'demo'`);
        console.log(`stored (glasshouse level|dew): ${stored}`);
        expect(stored).toBe(`2|${gained - 80}`);
    });
    await step('level-up-reveal-and-new-achievements', async () => {
        await go('/');
        for (let i = 0; i < 8; i += 1) {
            const title = `Level probe ${i} ${Date.now().toString(36)}`;
            await page.getByLabel('New task').fill(title);
            await page.getByLabel('New task').press('Enter');
            await row(title).getByRole('checkbox', { name: `Complete “${title}”` }).click();
            const levelUp = page.getByRole('dialog').filter({ hasText: /Level \d+/ });
            if (await levelUp.waitFor({ timeout: 2500 }).then(() => true, () => false)) break;
        }
        const reveal = page.getByRole('dialog').filter({ hasText: /Level \d+/ });
        await expect(reveal).toBeVisible();
        await expect(reveal).toContainText('moss joins your herbarium');
        await expect(reveal.getByTestId('species-card')).toHaveCount(1);
        await shot('garden-level-up-dialog');
        await reveal.getByRole('button', { name: 'Continue' }).click();
        const achievement = page.getByRole('dialog').filter({ hasText: /New achievements?/ });
        if (await achievement.waitFor({ timeout: 2500 }).then(() => true, () => false)) { await shot('garden-new-achievement'); await achievement.getByRole('button', { name: 'Continue' }).click(); }
        await expect(rail.locator('[data-test=species]')).toHaveText('2 of 48 mosses');
    });
    await step('greenhouse-plant-and-unplant', async () => {
        await go('/greenhouse');
        const { plantable } = await (await page.request.get('/api/greenhouse')).json();
        const borrowed = plantable.every((moss) => moss.pot !== null) ? plantable.find((moss) => moss.pot === 1) : null;
        const unplant = async (pot) => {
            await page.getByTestId(`pot-${pot}`).getByRole('button', { name: /^Unplant / }).click();
            await expect(page.getByTestId(`pot-${pot}`)).toContainText('Empty pot');
        };
        const plant = async (pot, moss) => {
            await page.getByTestId(`pot-${pot}`).getByRole('button', { name: 'Plant a moss' }).click();
            const dialog = page.getByRole('dialog', { name: `Plant a moss in pot ${pot}` });
            await dialog.locator(moss).first().click();
            await expect(dialog).toBeHidden();
            await expect(page.getByTestId(`pot-${pot}`)).not.toContainText('Empty pot');
        };
        if (borrowed) await unplant(1);
        await plant(2, '[data-test^=plant-]:not([aria-disabled="true"])');
        await unplant(2);
        if (borrowed) await plant(1, `[data-test="plant-${borrowed.species}"]`);
    });
};
