export default async ({ page, expect, main, go, row, step }) => {
    await step('task-row-parts', async () => {
        await go('/');
        const r = row('Water the ferns');
        await expect(r.getByRole('checkbox', { name: 'Complete “Water the ferns”' })).toBeVisible();
        await expect(r.getByText('Plant', { exact: true })).toBeVisible();
        await expect(r.getByText('Home', { exact: true })).toBeVisible();
        await expect(r.getByText('Every week')).toBeVisible();
        await expect(row('Prepare the sprint demo').getByRole('img', { name: 'Has notes' })).toBeVisible();
        await expect(row('Pay the electricity bill').getByText(/^Due/)).toBeVisible();
        await expect(row('Colouring').getByText(/Subtask of/)).toBeVisible();
        await expect(r.getByRole('button', { name: /Add to today|Remove from today/ })).toBeVisible();
        await expect(r.getByRole('button', { name: 'Plan' })).toBeVisible();
        await expect(r.getByRole('button', { name: 'More actions for “Water the ferns”' })).toBeVisible();
    });
    await step('task-plan-menu', async () => {
        await go('/');
        await row('Water the ferns').getByRole('button', { name: 'Plan' }).click();
        await expect(page.getByText('Plan it for…')).toBeVisible();
        for (const name of ['Today', 'Tomorrow', 'Next week', 'Pick a date', 'Not planned']) await expect(page.getByRole('button', { name: new RegExp(`^${name}`) }).last()).toBeVisible();
    });
    await step('task-menu', async () => {
        await go('/');
        await row('Water the ferns').getByRole('button', { name: 'More actions for “Water the ferns”' }).click();
        const menu = page.getByRole('menu');
        for (const name of ['Edit', 'Add a subtask', 'Select', 'Delete task']) await expect(menu.getByRole('menuitem', { name })).toBeVisible();
        for (const name of [/Water/, /Plant/, /Trim/, /Compost/, /Unsorted/]) await expect(menu.getByRole('menuitemradio', { name })).toBeVisible();
    });
    await step('task-menu-subtask-promote', async () => {
        await go('/');
        await row('Colouring').getByRole('button', { name: /More actions for/ }).click();
        await expect(page.getByRole('menuitem', { name: 'Make it a standalone task' })).toBeVisible();
    });
    await step('task-editor', async () => {
        await go('/');
        await row('Water the ferns').getByRole('button', { name: 'More actions for “Water the ferns”' }).click();
        await page.getByRole('menuitem', { name: 'Edit' }).click();
        const dialog = page.getByRole('dialog', { name: 'Edit task' });
        for (const label of ['Title', 'Notes', 'Project', 'Deadline', 'Repeat', 'Subtasks', 'Matrix quadrant']) await expect(dialog.getByText(label, { exact: true }).first()).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Delete task' })).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Save changes' })).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeVisible();
    });
    await step('task-keys-edit-and-subtask', async () => {
        await go('/');
        await row('Pay the electricity bill').focus();
        await page.keyboard.press('e');
        await expect(page.getByRole('dialog', { name: 'Edit task' })).toBeVisible();
        await page.keyboard.press('Escape');
        await row('Pay the electricity bill').focus();
        await page.keyboard.press('s');
        await expect(page.getByPlaceholder('Add a step, e.g. sketch')).toBeVisible();
    });
    await step('task-subtask-fold', async () => {
        await go('/all');
        await expect(main.getByRole('button', { name: /^(Show|Hide) the subtasks of/ }).first()).toBeVisible();
        await main.getByRole('button', { name: /^Show the subtasks of/ }).first().click();
        await expect(main.getByRole('checkbox', { name: /^Complete “Colouring”/ })).toBeVisible();
    });
    await step('task-select-and-bulk-bar', async () => {
        await go('/');
        await row('Water the ferns').getByRole('button', { name: 'More actions for “Water the ferns”' }).click();
        await page.getByRole('menuitem', { name: 'Select' }).click();
        const bar = page.getByRole('toolbar', { name: 'Selected tasks' }).or(page.getByRole('region', { name: 'Selected tasks' })).or(page.locator('.bulk-bar'));
        await expect(bar.getByText(/1 selected/)).toBeVisible();
        for (const name of ['Complete', 'Plan', 'Matrix', 'Move', 'Deselect all', 'Delete the selected tasks']) await expect(bar.getByRole('button', { name })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(bar).toBeHidden();
    });
    await step('task-select-button', async () => {
        await go('/');
        const toggle = main.locator('.page-header').getByRole('button', { name: /^(Select|Cancel)$/ });
        await toggle.click();
        await main.getByRole('checkbox', { name: 'Select “Water the ferns”' }).click();
        await expect(page.locator('.bulk-bar').getByText(/1 selected/)).toBeVisible();
        await toggle.click();
        await expect(page.locator('.bulk-bar')).toBeHidden();
        await expect(main.getByRole('checkbox', { name: 'Select “Water the ferns”' })).toHaveCount(0);
    });
    await step('task-drag-handle-present', async () => {
        await go('/');
        await expect(main.locator('.task-row[draggable=true]').first()).toBeVisible();
    });
    await step('task-toast-undo-on-delete', async () => {
        await go('/');
        const title = `Delete probe ${Date.now().toString(36)}`;
        await page.getByLabel('New task').fill(title);
        await page.getByLabel('New task').press('Enter');
        await row(title).getByRole('button', { name: /More actions for/ }).click();
        await page.getByRole('menuitem', { name: 'Edit' }).click();
        await page.getByRole('button', { name: 'Delete task' }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Delete task' }).click();
        await expect(page.getByTestId('toast').filter({ hasText: 'deleted' })).toBeVisible();
    });
};
