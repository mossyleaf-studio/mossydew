export default async ({ page, expect, shot, sql }) => {
    const stored = () => sql(`select adhd_mode from app_user where account_id = 'demo'`);
    const toggle = page.getByRole('switch', { name: 'ADHD mode' });
    const saved = () => page.waitForResponse((r) => r.url().endsWith('/api/me/adhd-mode'));
    expect(stored()).toBe('f');

    await page.goto('/settings');
    await expect(toggle).not.toBeChecked();
    const on = saved();
    await toggle.click();
    await on;
    await page.getByRole('dialog', { name: 'ADHD mode is on' }).getByRole('button', { name: 'Got it' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-adhd', 'on');
    expect(stored()).toBe('t');
    await shot('adhd-1-settings-on');

    await page.getByRole('link', { name: 'Today', exact: true }).first().click();
    const next = page.locator('.next-up');
    await expect(next).toBeVisible();
    for (const name of ['Start', 'Done', 'Tomorrow', 'Swap']) await expect(next.getByText(name, { exact: true })).toBeVisible();
    await shot('adhd-2-next-up-card');

    await page.goto('/settings');
    const off = saved();
    await toggle.click();
    await off;
    await expect(toggle).not.toBeChecked();
    expect(stored()).toBe('f');
    console.log('adhd_mode stored: f -> t -> f (switched back off)');
};
