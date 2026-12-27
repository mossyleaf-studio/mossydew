export default async ({ page, expect, shot, sql, base, rail, main, go, row, heading, step }) => {
    await step('today-plain', async () => {
        await go('/');
        await heading('Today');
        await expect(main.getByText(/tasks? left/)).toBeVisible();
        await expect(page.getByLabel('New task')).toBeVisible();
        await expect(main.getByText('Planned for earlier days')).toBeVisible();
        await expect(main.getByRole('button', { name: 'Move all to today' })).toBeVisible();
        await expect(main.getByRole('button', { name: 'Wrap up the day' })).toBeVisible();
        await expect(main.getByText(/^Done today/)).toBeVisible();
    });
    await step('today-key-n-focuses-composer', async () => {
        await go('/');
        await page.keyboard.press('n');
        await expect(page.getByLabel('New task')).toBeFocused();
    });
    await step('complete-task', async () => {
        await go('/');
        const title = `Take out the bins ${Date.now().toString(36)}`;
        const xp = () => Number(sql(`select p.xp from player p join app_user u on u.id = p.owner_id where u.account_id = 'demo'`));
        const xpBefore = xp();
        await page.getByLabel('New task').fill(title);
        await page.getByLabel('New task').press('Enter');
        await expect(row(title)).toBeVisible();
        await shot('today-and-inbox-complete-task-added');
        await row(title).getByRole('checkbox', { name: `Complete “${title}”` }).click();
        await expect(rail.locator('.player-progress__burst').first()).toContainText('XP');
        await expect(row(title).getByRole('checkbox', { name: `Reopen “${title}”` })).toBeVisible();
        const stored = sql(`select completed_at is not null, reward_xp, reward_dew from task where title = '${title}'`);
        console.log(`stored task (completed, xp, dew): ${stored}; player xp ${xpBefore} -> ${xp()}`);
        expect(stored.startsWith('t|')).toBe(true);
        expect(xp()).toBeGreaterThan(xpBefore);
    });
    await step('inbox', async () => {
        await go('/inbox');
        await heading('Inbox');
        await expect(main.getByText('Tasks without a project.')).toBeVisible();
        const title = `Inbox probe ${Date.now().toString(36)}`;
        await page.getByLabel('New task').fill(title);
        await page.getByLabel('New task').press('Enter');
        await expect(row(title)).toBeVisible();
    });
    await step('inbox-sort-without-adhd', async () => {
        await go('/inbox');
        await main.getByRole('button', { name: 'Sort one at a time' }).click();
        await expect(page).toHaveURL(`${base}/inbox/sort`);
        await heading('Sort the inbox');
        await expect(page.getByTestId('sort-progress')).toBeVisible();
        await expect(page.getByText('How long will it take?')).toHaveCount(0);
        await page.getByRole('button', { name: /^Someday/ }).click();
        await page.getByRole('button', { name: /^(Stop here|Back to the inbox)$/ }).first().click();
        await expect(page).toHaveURL(`${base}/inbox`);
    });
    await step('brain-dump-without-adhd', async () => {
        await go('/');
        await main.getByRole('button', { name: 'Brain dump' }).click();
        const dialog = page.getByRole('dialog', { name: 'Brain dump' });
        await dialog.getByLabel('Your thoughts').fill('Oil the gate\nRing the bank');
        await dialog.getByRole('button', { name: 'Save 2 thoughts' }).click();
        await dialog.getByRole('button', { name: 'Sort them now' }).click();
        await expect(page).toHaveURL(`${base}/inbox/sort`);
        for (const progress of ['1 of 2', '2 of 2']) {
            await expect(page.getByTestId('sort-progress')).toHaveText(progress);
            await page.getByRole('button', { name: /^Someday/ }).click();
        }
        await expect(page.getByText('All sorted', { exact: true })).toBeVisible();
    });
    await step('today-move-all-to-today', async () => {
        await go('/');
        await main.getByRole('button', { name: 'Move all to today' }).click();
        await expect(main.getByText('Planned for earlier days')).toHaveCount(0);
    });
};
