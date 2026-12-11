export default async ({ page, expect, shot, sql }) => {
    const name = `Garden ${Date.now().toString(36)}`;
    const title = `Order seeds ${Date.now().toString(36)}`;

    await page.locator('.shell__rail').getByRole('button', { name: 'New project' }).click();
    await page.getByRole('dialog').getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Create project' }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.locator('.shell__rail .nav-menu__link--project', { hasText: name })).toBeVisible();

    await page.getByLabel('New task').fill(title);
    await page.getByLabel('New task').press('Enter');
    await expect(page.locator('.shell__main .task-row', { hasText: title })).toBeVisible();
    await shot('projects-1-task-in-project');

    await page.goto('/projects');
    await expect(page.locator('.shell__main .projects__link', { hasText: name })).toBeVisible();
    await shot('projects-2-list');

    const stored = sql(`select p.name, t.title from task t join project p on p.id = t.project_id where t.title = '${title}'`);
    console.log(`stored (project|task): ${stored}`);
    expect(stored).toBe(`${name}|${title}`);
};
