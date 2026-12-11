export default async ({ page, expect, shot, sql }) => {
    const title = `Fix the leak ${Date.now().toString(36)}`;
    const row = page.locator('.shell__main .task-row', { hasText: title });

    await page.getByLabel('New task').fill(title);
    await page.getByLabel('New task').press('Enter');
    await row.getByRole('button', { name: `More actions for “${title}”` }).click();
    await page.getByRole('menuitemradio', { name: /Water/ }).click();
    await expect(row).toHaveClass(/task-row--do_first/);
    await shot('matrix-1-sorted-on-today');

    await page.locator('.shell__rail').getByRole('link', { name: 'Tasks', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Matrix' })).toBeVisible();
    await expect(page.locator('.matrix__zone--do_first .task-row', { hasText: title })).toBeVisible();
    await shot('matrix-2-in-water-box');

    const quadrant = sql(`select quadrant from task where title = '${title}'`);
    console.log(`stored quadrant: ${quadrant}`);
    expect(quadrant).toBe('do_first');
};
