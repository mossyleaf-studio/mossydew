export default async ({ page, expect, shot, sql }) => {
    const stored = () => sql(`select settings->>'adhdMode' from app_user where account_id = 'demo'`);
    const toggle = page.getByRole('switch', { name: 'ADHD mode' });
    const saved = () => page.waitForResponse((r) => r.url().endsWith('/api/me/settings'));
    expect(stored()).toBe('false');

    await page.goto('/settings');
    await expect(toggle).not.toBeChecked();
    const on = saved();
    await toggle.click();
    await on;
    await page.getByRole('dialog', { name: 'ADHD mode is on' }).getByRole('button', { name: 'Got it' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-adhd', 'on');
    expect(stored()).toBe('true');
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
    expect(stored()).toBe('false');
    console.log('adhdMode stored: false -> true -> false (switched back off)');
};
