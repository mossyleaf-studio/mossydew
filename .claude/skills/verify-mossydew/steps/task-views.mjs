export default async ({ page, expect, shot, sql, main, go, row, heading, nav, step }) => {
    await step('matrix-page', async () => {
        await go('/');
        const unsortedTitle = `Unsorted probe ${Date.now().toString(36)}`;
        await page.getByLabel('New task').fill(unsortedTitle);
        await page.getByLabel('New task').press('Enter');
        await expect(row(unsortedTitle)).toBeVisible();
        await go('/matrix');
        await heading('Matrix');
        for (const q of ['do_first', 'schedule', 'delegate', 'eliminate']) await expect(main.locator(`.matrix__zone--${q}`)).toBeVisible();
        for (const text of ['Urgent', 'Not urgent', 'Important', 'Not important']) await expect(main.getByText(text, { exact: true }).first()).toBeVisible();
        for (const [q, name] of [['do_first', 'Water'], ['schedule', 'Plant'], ['delegate', 'Trim'], ['eliminate', 'Compost']]) await expect(main.locator(`.matrix__zone--${q}`)).toContainText(name);
        await expect(main.getByText(/^Unsorted/).first()).toBeAttached();
    });
    await step('matrix-project-filter', async () => {
        await go('/matrix');
        const filter = main.getByRole('group', { name: 'Filter by project' }).or(main.locator('.project-filter'));
        await filter.getByText('Work', { exact: true }).first().click();
        await expect(filter.getByText('Show all')).toBeVisible();
        await filter.getByText('Show all').click();
    });
    await step('matrix-classify', async () => {
        await go('/');
        const title = `Fix the leak ${Date.now().toString(36)}`;
        await page.getByLabel('New task').fill(title);
        await page.getByLabel('New task').press('Enter');
        await row(title).getByRole('button', { name: `More actions for “${title}”` }).click();
        await page.getByRole('menuitemradio', { name: /Water/ }).click();
        await expect(row(title)).toHaveClass(/task-row--do_first/);
        await shot('task-views-matrix-sorted-on-today');
        await nav('Tasks').click();
        await heading('Matrix');
        await expect(page.locator('.matrix__zone--do_first .task-row', { hasText: title })).toBeVisible();
        const quadrant = sql(`select quadrant from task where title = '${title}'`);
        console.log(`stored quadrant: ${quadrant}`);
        expect(quadrant).toBe('do_first');
    });
    await step('upcoming-page', async () => {
        await go('/upcoming');
        await heading('Upcoming');
        await expect(main.getByRole('button', { name: 'Previous week' })).toBeVisible();
        await expect(main.getByRole('button', { name: 'Next week' })).toBeVisible();
        await main.getByRole('button', { name: 'Next week' }).click();
        await expect(main.getByText('Nothing planned').first()).toBeVisible();
        await main.getByRole('button', { name: 'This week' }).click();
        await expect(main.locator('.upcoming__day')).toHaveCount(7);
    });
    await step('all-tasks-page', async () => {
        await go('/all');
        await heading('All tasks');
        await expect(main.getByText(/\d+ open/)).toBeVisible();
        await expect(main.locator('.task-group').first()).toBeVisible();
    });
    await step('done-page', async () => {
        await go('/done');
        await heading('Done');
        await expect(main.getByText('Water the plants')).toBeVisible();
    });
    await step('done-reopen', async () => {
        await go('/done');
        await main.getByRole('checkbox', { name: 'Reopen “Water the plants”' }).click();
        await expect(main.getByText('Water the plants')).toHaveCount(0);
    });
};
