export default async ({ page, expect, rail, main, go, heading, step }) => {
    await step('settings-page', async () => {
        await go('/settings');
        await heading('Settings');
        await expect(main.getByText('demo@mossydew.local')).toBeVisible();
        for (const label of ['Time zone', 'Language', 'Dewdrop sound when a task is done', 'Moss Mysteries', 'ADHD mode', 'Appearance', 'Import from Super Productivity', 'API access', 'App', 'Account']) await expect(main.getByText(label, { exact: true }).first()).toBeVisible();
        await expect(main.getByRole('link', { name: 'Manage my mossyleaf account' })).toBeVisible();
        await expect(main.getByRole('button', { name: 'Sign out' })).toBeVisible();
        await expect(main.getByRole('link', { name: 'Credits and licences' })).toBeVisible();
    });
    await step('settings-appearance', async () => {
        await go('/settings');
        for (const name of ['Moss', 'Terracotta', 'Fjord', 'Plum', 'Night', 'Classic', 'Cozy', 'Lucide', 'Phosphor']) await expect(main.getByRole('radio', { name })).toBeVisible();
        const choose = (group, name) => main.getByRole('radiogroup', { name: group }).getByRole('radio', { name }).click();
        await choose('Theme', 'Night');
        await expect(page.locator('html')).toHaveCSS('color-scheme', /./);
        await choose('Design', 'Cozy');
        await expect(page.locator('html')).toHaveAttribute('data-design', 'cozy');
        await choose('Icons', 'Phosphor');
        await choose('Theme', 'Moss');
        await choose('Design', 'Classic');
        await choose('Icons', 'Lucide');
        await expect(page.locator('html')).not.toHaveAttribute('data-design', 'cozy');
    });
    await step('settings-language-french', async () => {
        await go('/settings');
        await main.getByRole('combobox').nth(1).click();
        await page.getByRole('option', { name: /Français/ }).click();
        await expect(page.getByRole('heading', { level: 1, name: /Réglages|Paramètres/ })).toBeVisible();
        await main.getByRole('combobox').nth(1).click();
        await page.getByRole('option', { name: /English/ }).click();
        await heading('Settings');
    });
    await step('settings-timezone-select', async () => {
        await go('/settings');
        await main.getByRole('combobox').nth(0).click();
        await expect(page.getByRole('option').first()).toBeVisible();
    });
    await step('settings-import-install', async () => {
        await go('/settings');
        await expect(main.getByRole('button', { name: 'Choose a backup file…' })).toBeVisible();
        await expect(main.getByText(/Install MossyDew|own window/).first()).toBeVisible();
    });
    await step('settings-api-token', async () => {
        await go('/settings');
        await main.getByLabel('App name').fill('Phone app');
        await main.getByRole('button', { name: 'Add a token' }).click();
        await expect(main.locator('.api-tokens__secret code')).toHaveText(/^mdp_/);
        await main.getByRole('button', { name: 'Revoke the token of Phone app' }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke token' }).click();
        await expect(main.locator('.api-tokens__item')).toHaveCount(0);
    });
    await step('credits-page', async () => {
        await go('/settings');
        await main.getByRole('link', { name: 'Credits and licences' }).click();
        await heading('Credits');
        await expect(main.getByText('Moss photos')).toBeVisible();
        await expect(rail.getByRole('link', { name: 'Settings', exact: true })).toHaveClass(/active/);
    });
    await step('changelog-page', async () => {
        await go('/settings');
        await main.getByRole('link', { name: 'What\'s new' }).click();
        await heading('What\'s new');
        await expect(rail.getByRole('link', { name: 'Settings', exact: true })).toHaveClass(/active/);
    });
    await step('adhd-widget-endpoint-needs-token', async () => {
        const response = await page.request.get('/widget/today');
        expect([401, 403]).toContain(response.status());
    });
};
