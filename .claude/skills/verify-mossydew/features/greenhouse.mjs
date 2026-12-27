export default async ({ page, expect, shot, sql }) => {
    const dew = () => Number(sql(`select g.dew from greenhouse g join app_user u on u.id = g.owner_id where u.account_id = 'demo'`));
    const railDew = page.locator('.shell__rail [data-test=dew] .tabular');
    const before = dew();

    for (const title of ['Stretching, 15 minutes', 'Water the ferns']) {
        const saved = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/complete'));
        await page.locator('.shell__main .task-row', { hasText: title }).getByRole('checkbox', { name: `Complete “${title}”` }).click();
        await saved;
        await expect(page.locator('.shell__main .task-row', { hasText: title }).getByRole('checkbox', { name: /^Reopen/ })).toBeVisible();
    }
    await expect(railDew).toHaveText(String(dew()));
    console.log(`dew ${before} -> ${dew()}`);
    expect(dew()).toBeGreaterThanOrEqual(80);

    await page.locator('.shell__rail').getByRole('link', { name: 'Garden' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Greenhouse' })).toBeVisible();
    await expect(page.getByTestId('dew-balance')).toHaveText(String(dew()));
    await expect(page.getByText('Opens at glasshouse level 2')).toBeVisible();
    await shot('greenhouse-1-before-upgrade');

    const gained = dew();
    await page.getByTestId('facility-glasshouse').getByRole('button', { name: 'Upgrade the Glasshouse to level 2' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Upgrade for 80 dew', exact: true }).click();
    await expect(page.getByTestId('facility-glasshouse')).toContainText('2 / 11');
    await expect(page.getByTestId('pot-3')).toContainText('Empty pot');
    await expect(page.getByTestId('dew-balance')).toHaveText(String(gained - 80));
    await shot('greenhouse-2-after-upgrade');

    const stored = sql(`select g.facilities_glasshouse, g.dew from greenhouse g join app_user u on u.id = g.owner_id where u.account_id = 'demo'`);
    console.log(`stored (glasshouse level|dew): ${stored}`);
    expect(stored).toBe(`2|${gained - 80}`);
};
