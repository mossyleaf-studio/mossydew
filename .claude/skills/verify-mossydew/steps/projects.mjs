export default async ({ page, expect, shot, sql, rail, main, go, row, heading, step }) => {
    await step('projects-list', async () => {
        await go('/projects');
        await heading('Projects');
        await expect(main.locator('.projects__link')).toHaveCount(5);
        await expect(main.locator('.projects__link--inbox')).toBeVisible();
        await expect(main.getByRole('button', { name: 'New project' })).toBeVisible();
        await main.locator('.projects__link', { hasText: 'Work' }).focus();
        await page.keyboard.press('Alt+ArrowUp');
        await expect(main.locator('.projects__name').nth(2)).toHaveText('Work');
    });
    await step('project-page-edit-delete', async () => {
        await go('/projects');
        await main.locator('.projects__link', { hasText: 'Health' }).click();
        await heading('Health');
        await expect(main.getByText(/open tasks?/)).toBeVisible();
        await expect(page.getByLabel('New task')).toHaveAttribute('placeholder', 'Add a task to Health');
        await main.getByRole('button', { name: 'Edit project' }).click();
        const dialog = page.getByRole('dialog', { name: 'Edit project' });
        await expect(dialog.getByLabel('Name')).toHaveValue('Health');
        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await main.getByRole('button', { name: 'Delete project' }).click();
        await expect(page.getByRole('alertdialog')).toContainText('its completed tasks stay in Done');
        await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
    });
    await step('project-empty-state', async () => {
        await go('/');
        await rail.getByRole('button', { name: 'New project' }).click();
        const dialog = page.getByRole('dialog', { name: 'New project' });
        await dialog.getByLabel('Name').fill('Empty shelf');
        await dialog.getByRole('button', { name: 'Create project' }).click();
        await heading('Empty shelf');
        await expect(main.getByText('No tasks yet')).toBeVisible();
    });
    await step('project-create-with-task', async () => {
        await go('/');
        const name = `Garden ${Date.now().toString(36)}`;
        const title = `Order seeds ${Date.now().toString(36)}`;
        await rail.getByRole('button', { name: 'New project' }).click();
        await page.getByRole('dialog').getByLabel('Name').fill(name);
        await page.getByRole('button', { name: 'Create project' }).click();
        await heading(name);
        await expect(rail.locator('.nav-menu__link--project', { hasText: name })).toBeVisible();
        await page.getByLabel('New task').fill(title);
        await page.getByLabel('New task').press('Enter');
        await expect(row(title)).toBeVisible();
        await shot('projects-task-in-project');
        await go('/projects');
        await expect(main.locator('.projects__link', { hasText: name })).toBeVisible();
        const stored = sql(`select p.name, t.title from task t join project p on p.id = t.project_id where t.title = '${title}'`);
        console.log(`stored (project|task): ${stored}`);
        expect(stored).toBe(`${name}|${title}`);
    });
};
