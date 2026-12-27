export default async ({ page, expect, shot, base, rail, main, go, heading, nav, step }) => {
    await step('shell-rail', async () => {
        await go('/');
        for (const name of ['Today', 'Inbox', 'Tasks', 'Garden', 'Progress', 'Friends', 'Settings', 'All projects']) await expect(nav(name)).toBeVisible();
        await expect(rail.getByRole('button', { name: 'New project' })).toBeVisible();
        await expect(rail.locator('[data-test=species]')).toContainText('mosses');
        await expect(rail.locator('[data-test=dew]')).toBeVisible();
        await expect(rail.locator('[data-test=streak]')).toBeVisible();
        await expect(rail.locator('.nav-menu__link--project')).toHaveCount(4);
        await rail.getByRole('button', { name: /Projects/ }).first().click();
        await expect(rail.locator('.nav-menu__link--project')).toHaveCount(0);
        await rail.getByRole('button', { name: /Projects/ }).first().click();
    });
    await step('shell-skip-link', async () => {
        await go('/');
        await page.keyboard.press('Tab');
        await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    });
    await step('shell-section-tabs', async () => {
        await go('/matrix');
        const tabs = page.getByRole('navigation', { name: 'Task views' });
        for (const name of ['Matrix', 'Upcoming', 'All tasks', 'Done']) await expect(tabs.getByRole('link', { name })).toBeVisible();
        await go('/greenhouse');
        const garden = page.getByRole('navigation', { name: 'Garden' });
        for (const name of ['Greenhouse', 'Herbarium']) await expect(garden.getByRole('link', { name })).toBeVisible();
        await expect(garden.getByRole('link', { name: 'Mysteries' })).toHaveCount(0);
        await go('/stats');
        const progress = page.getByRole('navigation', { name: 'Progress' });
        for (const name of ['Statistics', 'Achievements']) await expect(progress.getByRole('link', { name })).toBeVisible();
    });
    await step('shell-phone-tabs-and-drawer', async () => {
        await page.setViewportSize({ width: 390, height: 800 });
        try {
            await go('/');
            const tabs = page.locator('.shell__tabs');
            for (const name of ['Today', 'Inbox', 'Tasks', 'Garden', 'Menu']) await expect(tabs.getByText(name, { exact: true })).toBeVisible();
            await expect(page.locator('.shell__strip .player-progress')).toBeVisible();
            await tabs.getByRole('button', { name: 'Menu' }).click();
            const drawer = page.getByRole('dialog');
            await expect(drawer.getByRole('link', { name: 'Settings' })).toBeVisible();
            await shot('shell-and-navigation-phone-drawer');
            await drawer.getByRole('button', { name: 'Close' }).click();
            await expect(drawer).toBeHidden();
        } finally { await page.setViewportSize({ width: 1440, height: 900 }); }
    });
    await step('shell-not-found', async () => {
        await go('/no-such-page');
        await expect(main.getByText('Page not found')).toBeVisible();
        await page.getByRole('link', { name: 'Back to today' }).click();
        await heading('Today');
    });
    await step('shell-redirect-today', async () => {
        await go('/today');
        await expect(page).toHaveURL(`${base}/`);
    });
    await step('shell-guarded-routes', async () => {
        await go('/focus/01J00000000000000000000000');
        await expect(page).toHaveURL(`${base}/`);
    });
    await step('shell-new-project-from-rail', async () => {
        await go('/');
        await rail.getByRole('button', { name: 'New project' }).click();
        const dialog = page.getByRole('dialog', { name: 'New project' });
        for (const colour of ['Moss', 'Lichen', 'Fjord', 'Heather', 'Blossom', 'Berry', 'Rust', 'Honey']) await expect(dialog.getByRole('radio', { name: colour })).toBeVisible();
        await dialog.getByRole('button', { name: 'Cancel' }).click();
    });
};
