export default async ({ page, expect, shot, sql }) => {
    const title = `Take out the bins ${Date.now().toString(36)}`;
    const row = page.locator('.shell__main .task-row', { hasText: title });
    const xpBefore = Number(sql(`select p.xp from player p join app_user u on u.id = p.owner_id where u.account_id = 'demo'`));

    await page.getByLabel('New task').fill(title);
    await page.getByLabel('New task').press('Enter');
    await expect(row).toBeVisible();
    await shot('complete-task-1-added');

    await row.getByRole('checkbox', { name: `Complete “${title}”` }).click();
    await expect(page.locator('.shell__rail .player-progress__burst').first()).toContainText('XP');
    await expect(row.getByRole('checkbox', { name: `Reopen “${title}”` })).toBeVisible();
    await shot('complete-task-2-completed');

    const stored = sql(`select completed_at is not null, reward_xp, reward_dew from task where title = '${title}'`);
    const xpAfter = Number(sql(`select p.xp from player p join app_user u on u.id = p.owner_id where u.account_id = 'demo'`));
    console.log(`stored task (completed, xp, dew): ${stored}; player xp ${xpBefore} -> ${xpAfter}`);
    expect(stored.startsWith('t|')).toBe(true);
    expect(xpAfter).toBeGreaterThan(xpBefore);
};
