export default async ({ page, expect, shot, sql, base, session }) => {
    const results = [];
    const rail = page.locator('.shell__rail');
    const main = page.locator('.shell__main');
    const nav = (name) => rail.getByRole('link', { name, exact: true });
    const heading = (name) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    const row = (title) => main.locator('.task-row', { hasText: title });
    const go = async (path) => { await page.keyboard.press('Escape'); await page.goto(path); await page.waitForLoadState('networkidle'); };
    const only = process.env.TOUR_ONLY?.split(',');
    const step = async (id, fn) => {
        if (only && !only.some((prefix) => id.startsWith(prefix))) return;
        try {
            await fn();
            await shot(`tour-${id}`);
            results.push([id, 'ok']);
        } catch (e) {
            await shot(`tour-${id}-FAILED`).catch(() => {});
            results.push([id, 'FAIL', e.message.split('\n').slice(0, 4).join(' | ')]);
            await page.keyboard.press('Escape').catch(() => {});
        }
    };
    const clickByText = (scope, text) => scope.getByText(text, { exact: true }).first().click();
    const setSwitch = async (name, on) => {
        await go('/settings');
        const toggle = page.getByRole('switch', { name });
        if ((await toggle.isChecked()) === on) return;
        const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().includes('/api/me/'));
        await toggle.click();
        await saved;
        const dialog = page.getByRole('dialog', { name: 'ADHD mode is on' });
        if (await dialog.isVisible().catch(() => false)) await dialog.getByRole('button', { name: 'Got it' }).click();
    };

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
        await shot('tour-shell-phone-drawer');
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
        for (const name of ['Edit', 'Add a subtask', 'Select']) await expect(menu.getByRole('menuitem', { name })).toBeVisible();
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
        await dialog.getByLabel('Name').fill('Tour empty');
        await dialog.getByRole('button', { name: 'Create project' }).click();
        await heading('Tour empty');
        await expect(main.getByText('No tasks yet')).toBeVisible();
    });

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
        await main.getByLabel('App name').fill('Tour app');
        await main.getByRole('button', { name: 'Add a token' }).click();
        await expect(main.locator('.api-tokens__secret code')).toHaveText(/^mdp_/);
        await main.getByRole('button', { name: 'Revoke the token of Tour app' }).click();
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

    await step('adhd-switch-on-with-intro', async () => {
        await go('/settings');
        const toggle = page.getByRole('switch', { name: 'ADHD mode' });
        const saved = page.waitForResponse((r) => r.url().endsWith('/api/me/adhd-mode'));
        await toggle.click();
        await saved;
        const dialog = page.getByRole('dialog', { name: 'ADHD mode is on' });
        for (const lead of ['Next up', 'Focus', 'A lighter day', 'No guilt']) await expect(dialog.getByText(lead, { exact: true })).toBeVisible();
        await dialog.getByRole('button', { name: 'Got it' }).click();
        await expect(main.getByRole('button', { name: 'What ADHD mode changes' })).toBeVisible();
        await main.getByRole('button', { name: 'What ADHD mode changes' }).click();
        await expect(page.getByRole('dialog', { name: 'ADHD mode is on' })).toBeVisible();
        await page.getByRole('button', { name: 'Got it' }).click();
    });
    await step('adhd-today-next-up-card', async () => {
        await go('/');
        const next = main.locator('.next-up');
        await expect(next).toBeVisible();
        for (const text of ['Start', 'Done', 'Tomorrow', 'Swap']) await expect(next.getByText(text, { exact: true })).toBeVisible();
        const title = await next.locator('.next-up__title').innerText();
        await next.getByText('Swap', { exact: true }).click();
        await expect(next.locator('.next-up__title')).not.toHaveText(title);
    });
    await step('adhd-today-header-and-lists', async () => {
        await go('/');
        await expect(main.getByRole('button', { name: 'Select' })).toBeVisible();
        await expect(main.getByRole('button', { name: 'Low energy today' })).toBeVisible();
        await expect(main.getByRole('button', { name: 'Brain dump' }).first()).toBeVisible();
        await expect(main.getByText(/done today/).first()).toBeVisible();
        await expect(main.getByText('Wrap up the day')).toBeVisible();
        await expect(main.getByText(/Due tasks stay on today|task(s)? moves? to tomorrow/).first()).toBeVisible();
        await expect(main.getByText('Waiting from earlier days')).toBeVisible();
        await expect(main.getByRole('button', { name: 'Fresh start' })).toBeVisible();
        await expect(main.getByRole('button', { name: /^Do “.*” next$/ }).first()).toBeVisible();
        await expect(main.getByRole('button', { name: /^Move “.*” to tomorrow$/ }).first()).toBeVisible();
    });
    await step('adhd-low-energy-chip', async () => {
        await go('/');
        const chip = main.getByRole('button', { name: 'Low energy today' });
        await chip.click();
        await expect(chip).toHaveAttribute('aria-pressed', 'true');
        await expect(main.getByText('Low-energy day: small steps count.')).toBeAttached();
        await chip.click();
        await expect(chip).toHaveAttribute('aria-pressed', 'false');
    });
    await step('adhd-fresh-start-sheet', async () => {
        await go('/');
        await main.getByRole('button', { name: 'Fresh start' }).click();
        const dialog = page.getByRole('dialog');
        for (const option of ['Bring them all to today', 'Spread them over the next days', 'Unplan them']) await expect(dialog.getByText(option)).toBeVisible();
        await dialog.getByText('Bring them all to today').click();
        await expect(page.getByTestId('toast').filter({ hasText: 'brought to today' })).toBeVisible();
        await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
    });
    await step('adhd-brain-dump-and-sort', async () => {
        await go('/');
        await main.getByRole('button', { name: 'Brain dump' }).first().click();
        const dialog = page.getByRole('dialog', { name: 'Brain dump' });
        await dialog.getByLabel('Your thoughts').fill('Call the vet\nBuy stamps\nReply to Sam');
        await dialog.getByRole('button', { name: 'Save 3 thoughts' }).click();
        await expect(dialog.getByText('3 thoughts saved to the inbox.')).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Later' })).toBeVisible();
        await dialog.getByRole('button', { name: 'Sort them now' }).click();
        await expect(page).toHaveURL(`${base}/inbox/sort`);
    });
    await step('adhd-inbox-sort-page', async () => {
        await go('/inbox/sort');
        await expect(page.getByRole('heading', { name: 'Sort the inbox' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Stop here' })).toBeVisible();
        await expect(page.getByText(/^\d+ of \d+$/).first()).toBeVisible();
        for (const text of ['Today', 'Tomorrow', 'Next week', 'Someday']) await expect(page.getByRole('button', { name: new RegExp(text) }).first()).toBeVisible();
        for (const text of ['Optional', 'Delete']) await expect(page.getByText(text).first()).toBeVisible();
        await page.getByText('Optional').first().click();
        for (const text of ['Project', 'Important?', 'How long will it take?']) await expect(page.getByText(text).first()).toBeVisible();
        await page.getByRole('button', { name: /Tomorrow/ }).first().click();
        await expect(page.getByText(/^\d+ of \d+$/).first()).toBeVisible();
    });
    await step('adhd-inbox-sort-entry-and-brain-dump', async () => {
        await go('/inbox');
        await expect(main.getByRole('button', { name: 'Sort one at a time' })).toBeVisible();
        await expect(main.getByRole('button', { name: 'Brain dump' }).first()).toBeVisible();
        await main.getByRole('button', { name: 'Sort one at a time' }).click();
        await expect(page).toHaveURL(`${base}/inbox/sort`);
        await page.getByRole('button', { name: 'Stop here' }).click();
        await expect(page).toHaveURL(`${base}/inbox`);
    });
    await step('adhd-row-menu-focus-smaller-nest', async () => {
        await go('/');
        await main.getByRole('button', { name: /^Everything else today/ }).click();
        const target = row('Call the plumber about the leak');
        await target.getByRole('button', { name: /More actions for/ }).click();
        for (const name of ['Focus', 'Make it smaller', 'Make it a subtask of…']) await expect(page.getByRole('menuitem', { name })).toBeVisible();
        await page.getByRole('menuitem', { name: 'Make it a subtask of…' }).click();
        await expect(page.getByRole('dialog')).toContainText(/subtask of|Loading your tasks/);
        await page.keyboard.press('Escape');
        await target.getByRole('button', { name: /More actions for/ }).click();
        await page.getByRole('menuitem', { name: 'Make it smaller' }).click();
        const sheet = page.getByRole('dialog');
        await expect(sheet.getByText("What's the very first step?")).toBeVisible();
        for (const chip of ['Open the file', 'Gather what I need', 'Write one rough sentence', 'Send one message', 'Put it on my desk', 'Get my things out']) await expect(sheet.getByText(chip)).toBeVisible();
        await expect(sheet.getByPlaceholder('Or type your own')).toBeVisible();
        await sheet.getByText('Open the file').click();
        await expect(sheet.getByText('And then?')).toBeVisible();
    });
    await step('adhd-editor-duration-and-budget', async () => {
        await go('/');
        await row('Stretching, 15 minutes').getByRole('button', { name: /More actions for/ }).click();
        await page.getByRole('menuitem', { name: 'Edit' }).click();
        const dialog = page.getByRole('dialog', { name: 'Edit task' });
        await expect(dialog.getByText('Duration')).toBeVisible();
        await dialog.getByRole('radio', { name: /Half a day/ }).or(dialog.getByText('Half a day')).first().click();
        await dialog.getByRole('button', { name: 'Save changes' }).click();
        await expect(dialog).toBeHidden();
        await go('/');
        await expect(main.getByText(/About .* planned\./)).toBeVisible();
    });
    await step('adhd-select-bulk-undo', async () => {
        await go('/');
        await main.getByRole('button', { name: 'Select' }).click();
        await main.getByRole('checkbox', { name: 'Select “Stretching, 15 minutes”' }).click();
        const bar = page.locator('.bulk-bar');
        await bar.getByRole('button', { name: 'Complete' }).click();
        await expect(page.getByTestId('toast').filter({ hasText: /^Done: / })).toBeVisible();
        await page.getByTestId('toast').getByRole('button', { name: 'Undo' }).click();
    });
    await step('adhd-focus-page', async () => {
        await go('/');
        await main.locator('.next-up').getByText('Start', { exact: true }).click();
        await expect(page).toHaveURL(/\/focus\/[0-9A-Z]{26}$/);
        await expect(page.locator('.shell--bare')).toBeVisible();
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page.getByText('Just 5 minutes')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Start 5 minutes' })).toBeVisible();
        await expect(page.getByRole('button', { name: /^How long|Leave$/ }).first()).toBeAttached();
        for (const name of ["I'm stuck", 'Make it smaller', 'Leave', 'Done']) await expect(page.getByRole('button', { name }).first()).toBeVisible();
        await expect(page.getByRole('button', { name: 'Not now' })).toBeVisible();
    });
    await step('adhd-focus-timer', async () => {
        await page.getByRole('button', { name: 'Start 5 minutes' }).click();
        await expect(page.getByText(/min left|Less than a minute left/)).toBeVisible();
        await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
        await page.getByRole('button', { name: 'Stop' }).click();
    });
    await step('adhd-focus-stuck-sheet', async () => {
        await page.getByRole('button', { name: "I'm stuck" }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText("What's in the way?")).toBeVisible();
        for (const reason of ["It's too big", "I don't know where to start", "It's boring", 'It feels scary or uncomfortable', 'Not today']) await expect(dialog.getByText(reason)).toBeVisible();
        await dialog.getByText('Not today').click();
        for (const when of ['Tomorrow', 'Next week']) await expect(dialog.getByText(when).first()).toBeVisible();
        await dialog.getByRole('button', { name: 'Back' }).click();
        await dialog.getByText('It feels scary or uncomfortable').click();
        await expect(dialog.getByText("You don't need to feel comfortable to start. A clumsy first step still counts.")).toBeVisible();
        await dialog.getByRole('button', { name: 'Back' }).click();
        await dialog.getByText("It's boring").click();
        await expect(page.getByText(/min left/)).toBeVisible();
    });
    await step('adhd-focus-not-now-and-done', async () => {
        await page.getByRole('button', { name: 'Not now' }).click();
        await expect(page.getByRole('menuitem', { name: /Tomorrow/ })).toBeVisible();
        await expect(page.getByRole('menuitem', { name: /Next week/ })).toBeVisible();
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Done' }).first().click();
        await expect(page.getByText(/is done$/)).toBeVisible();
        await expect(page.getByRole('link', { name: 'Back to Today' }).or(page.getByRole('button', { name: 'Back to Today' }))).toBeVisible();
    });
    await step('adhd-focus-missing-task', async () => {
        await go('/focus/01J00000000000000000000000');
        await expect(page.getByText("This task isn't here any more")).toBeVisible();
    });
    await step('adhd-widget-endpoint-needs-token', async () => {
        const response = await page.request.get('/widget/today');
        expect([401, 403]).toContain(response.status());
    });
    await step('adhd-switch-off', async () => {
        await go('/settings');
        const saved = page.waitForResponse((r) => r.url().endsWith('/api/me/adhd-mode'));
        await page.getByRole('switch', { name: 'ADHD mode' }).click();
        await saved;
        await expect(page.locator('html')).not.toHaveAttribute('data-adhd');
    });

    await step('stats-page', async () => {
        await go('/stats');
        await heading('Statistics');
        for (const label of ['Completed', 'Last 30 days', 'This month', 'This week', 'Open', 'Overdue', 'Streak', 'Best streak', 'Completed per day', 'By quadrant', 'Deadlines met', 'By project']) await expect(main.getByText(label, { exact: true }).locator('visible=true').first()).toBeVisible();
        await expect(main.getByText(/% on time/)).toBeVisible();
    });
    await step('achievements-page', async () => {
        await go('/achievements');
        await expect(main.getByText(/\d+ of \d+ unlocked/)).toBeVisible();
        await expect(main.getByText(/Best streak: \d+ days?/)).toBeVisible();
        await expect(main.getByText(/^Unlocked /).first()).toBeVisible();
    });
    await step('mysteries-off-state', async () => {
        await go('/mysteries');
        await expect(main.getByText('Moss Mysteries is off, so completed tasks reveal no clues.')).toBeVisible();
        await expect(main.getByRole('link', { name: 'Turn it on in Settings' }).or(main.getByRole('button', { name: 'Turn it on in Settings' }))).toBeVisible();
    });
    await step('greenhouse-page', async () => {
        await go('/greenhouse');
        await heading('Greenhouse');
        for (const id of ['dew-balance', 'yield', 'watering', 'expedition', 'yield-formula', 'expedition-formula']) await expect(page.getByTestId(id)).toBeVisible();
        await expect(page.getByTestId('pot-1')).toContainText('Common Haircap Moss');
        await expect(page.getByTestId('pot-2')).toContainText('Empty pot');
        await expect(main.getByText('Opens at glasshouse level 2')).toBeVisible();
        for (const name of ['Glasshouse', 'Misters', 'Rain barrel']) await expect(page.getByTestId(`facility-${name === 'Rain barrel' ? 'rain_barrel' : name.toLowerCase()}`)).toBeVisible();
        await expect(page.getByTestId('dew-source-schedule')).toBeVisible();
        await expect(main.getByText('Where dew comes from')).toBeVisible();
        await expect(page.getByTestId('expedition')).toBeDisabled();
        await expect(main.locator('.expedition')).toContainText('dew short');
    });
    await step('greenhouse-change-and-plant-dialogs', async () => {
        await go('/greenhouse');
        await page.getByTestId('pot-1').getByRole('button', { name: 'Change' }).click();
        await expect(page.getByRole('dialog', { name: 'Plant a moss in pot 1' })).toBeVisible();
        await expect(page.getByRole('dialog').locator('[data-test^=plant-]').first()).toBeVisible();
        await page.keyboard.press('Escape');
        await page.getByTestId('pot-2').getByRole('button', { name: 'Plant a moss' }).click();
        await expect(page.getByRole('dialog', { name: 'Plant a moss in pot 2' })).toBeVisible();
        await page.keyboard.press('Escape');
    });
    await step('greenhouse-upgrade-confirm-cancel', async () => {
        await go('/greenhouse');
        await page.getByTestId('facility-glasshouse').getByRole('button', { name: 'Upgrade the Glasshouse to level 2' }).click();
        const confirm = page.getByRole('alertdialog');
        await expect(confirm).toContainText('Levels never drop');
        await confirm.getByRole('button', { name: 'Cancel' }).click();
        await expect(page.getByTestId('facility-misters').getByRole('button', { name: /Upgrade the Misters/ })).toBeDisabled();
    });
    await step('herbarium-page', async () => {
        await go('/herbarium');
        await heading('Herbarium');
        await expect(page.getByTestId('species-card')).toHaveCount(1);
        await expect(main.getByText(/No\. \d+/)).toBeVisible();
        await expect(main.getByText(/Collected /)).toBeVisible();
        await expect(main.getByText(/Photo: /)).toBeVisible();
        await expect(main.getByText('47 mosses left to find')).toBeVisible();
        await expect(main.locator('.herbarium__slot')).toHaveCount(47);
        await expect(main.getByText(/Rarity follows how often/)).toBeVisible();
        await go('/');
        await rail.locator('[data-test=species]').click();
        await expect(page).toHaveURL(`${base}/herbarium`);
    });
    await step('friends-invite-accept-goal-leave-remove', async () => {
        await go('/friends');
        await heading('Friends');
        await expect(main.getByText('No friends yet')).toBeVisible();
        await expect(main.getByRole('button', { name: 'New goal' })).toHaveCount(0);
        await main.getByRole('button', { name: 'Create an invitation link' }).click();
        const link = (await main.locator('.friends__invite code').innerText()).trim();
        await expect(main.getByRole('button', { name: 'Copy the link' })).toBeVisible();
        const fern = await session('fern-tour', { email: 'fern-tour@mossyleaf.test', name: 'Fern' });
        await fern.goto(link);
        await expect(fern.getByText('Friend invitation')).toBeVisible();
        await shot('tour-friends-join-page');
        await fern.getByRole('button', { name: 'Accept' }).click();
        await expect(fern).toHaveURL(`${base}/friends`);
        await expect(fern.locator('main').getByText('Demo', { exact: true })).toBeVisible();
        await go('/friends');
        await expect(main.getByText('Your friends')).toBeVisible();
        await expect(main.getByText('Fern')).toBeVisible();
        await expect(main.getByText(/^\d+ XP$/)).toBeVisible();
        await main.getByRole('button', { name: 'New goal' }).click();
        const dialog = page.getByRole('dialog', { name: 'New goal' });
        for (const label of ['Goal', 'Tasks to complete together', 'Ends on', 'With']) await expect(dialog.getByText(label, { exact: true })).toBeVisible();
        await dialog.getByLabel('Goal').fill('Tour goal');
        await dialog.getByLabel('Tasks to complete together').fill('5');
        await expect(dialog.getByRole('button', { name: 'Fern' })).toHaveAttribute('aria-pressed', 'true');
        await dialog.getByRole('button', { name: 'Open the calendar' }).click();
        await page.getByRole('button', { name: 'Next month' }).click();
        await page.getByRole('gridcell').filter({ hasText: /^15$/ }).first().click();
        await dialog.getByRole('button', { name: 'Start the goal' }).click();
        await expect(main.getByText('Tour goal')).toBeVisible();
        await expect(main.getByText(/0 of 5 tasks/)).toBeVisible();
        await shot('tour-friends-goal');
        await main.getByRole('button', { name: 'Leave “Tour goal”' }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Leave the goal' }).click();
        await expect(main.getByText('Tour goal')).toHaveCount(0);
        await main.getByRole('button', { name: 'Remove Fern from your friends' }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Remove friend' }).click();
        await expect(main.getByText('No friends yet')).toBeVisible();
    });
    await step('mysteries-case', async () => {
        await go('/settings');
        const saved = page.waitForResponse((r) => r.url().endsWith('/api/me/mysteries'));
        await page.getByRole('switch', { name: 'Moss Mysteries' }).click();
        await saved;
        await go('/mysteries');
        await expect(page.getByRole('navigation', { name: 'Garden' }).getByRole('link', { name: 'Mysteries' })).toBeVisible();
        await heading('Moss Mysteries');
        await page.getByTestId('open-case').click();
        await expect(page.getByTestId('board')).toBeVisible();
        await expect(page.getByTestId('person').first()).toBeVisible();
        await expect(main.getByText(/\d+ of \d+ placed/)).toBeVisible();
        await expect(main.getByText('Floor plan').first()).toBeVisible();
        await expect(main.getByText('North').first()).toBeAttached();
        const { investigation } = await (await page.request.get('/api/mystery')).json();
        await expect(main.getByRole('heading', { name: 'Board rules' })).toHaveCount(investigation.rules.length ? 1 : 0);
        await expect(page.getByTestId('board-rule')).toHaveCount(investigation.rules.length);
        await expect(main.getByText(/^Clues/i).first()).toBeAttached();
        await expect(main.getByText(/\d+ of \d+ clues revealed/)).toBeVisible();
        await expect(main.getByText('Accusation', { exact: true }).first()).toBeVisible();
        await expect(main.getByText('Place everyone on the plan first.')).toBeVisible();
        await expect(page.getByTestId('rules')).toBeVisible();
    });
    await step('mysteries-place-and-cross', async () => {
        await go('/mysteries');
        await page.getByTestId('person').first().click();
        await expect(main.getByText(/^Placing /)).toBeVisible();
        const free = page.locator('[data-test=cell]:not([aria-disabled=true])');
        await free.first().click();
        await expect(main.getByText(/1 of \d+ placed/)).toBeVisible();
        await free.nth(1).click();
        await expect(main.getByRole('button', { name: 'Clear crosses' })).toBeVisible();
        await free.nth(1).focus();
        await page.keyboard.press('ArrowRight');
        await main.getByRole('button', { name: 'Clear crosses' }).click();
        await page.getByTestId('rules').click();
        await expect(main.getByText('How to play').first()).toBeVisible();
    });
    await step('mysteries-clue-revealed-by-completing-a-task', async () => {
        await go('/');
        const title = `Clue probe ${Date.now().toString(36)}`;
        await page.getByLabel('New task').fill(title);
        await page.getByLabel('New task').press('Enter');
        await row(title).getByRole('checkbox', { name: `Complete “${title}”` }).click();
        await expect(page.getByTestId('toast').filter({ hasText: /new clue/i }).or(main.getByText(/clue/i)).first()).toBeVisible();
        await go('/mysteries');
        await expect(page.getByTestId('clue').first()).toBeVisible();
    });
    await step('mysteries-switch-off-keeps-case', async () => {
        await go('/settings');
        const saved = page.waitForResponse((r) => r.url().endsWith('/api/me/mysteries'));
        await page.getByRole('switch', { name: 'Moss Mysteries' }).click();
        await saved;
        await go('/mysteries');
        await expect(page.getByTestId('mysteries-off').or(main.getByText('Moss Mysteries is off'))).toBeVisible();
    });
    await step('level-up-reveal-and-new-achievements', async () => {
        await go('/');
        for (let i = 0; i < 8; i += 1) {
            const title = `Level probe ${i} ${Date.now().toString(36)}`;
            await page.getByLabel('New task').fill(title);
            await page.getByLabel('New task').press('Enter');
            await row(title).getByRole('checkbox', { name: `Complete “${title}”` }).click();
            const levelUp = page.getByRole('dialog').filter({ hasText: /Level \d+/ });
            if (await levelUp.waitFor({ timeout: 2500 }).then(() => true, () => false)) break;
        }
        const reveal = page.getByRole('dialog').filter({ hasText: /Level \d+/ });
        await expect(reveal).toBeVisible();
        await expect(reveal).toContainText('moss joins your herbarium');
        await expect(reveal.getByTestId('species-card')).toHaveCount(1);
        await shot('tour-level-up-reveal');
        await reveal.getByRole('button', { name: 'Continue' }).click();
        const achievement = page.getByRole('dialog').filter({ hasText: /New achievements?/ });
        if (await achievement.waitFor({ timeout: 2500 }).then(() => true, () => false)) { await shot('tour-new-achievement'); await achievement.getByRole('button', { name: 'Continue' }).click(); }
        await expect(rail.locator('[data-test=species]')).toHaveText('2 of 48 mosses');
    });
    await step('greenhouse-plant-and-unplant', async () => {
        await go('/greenhouse');
        const { plantable } = await (await page.request.get('/api/greenhouse')).json();
        const borrowed = plantable.every((moss) => moss.pot !== null) ? plantable.find((moss) => moss.pot === 1) : null;
        const unplant = async (pot) => {
            await page.getByTestId(`pot-${pot}`).getByRole('button', { name: /^Unplant / }).click();
            await expect(page.getByTestId(`pot-${pot}`)).toContainText('Empty pot');
        };
        const plant = async (pot, moss) => {
            await page.getByTestId(`pot-${pot}`).getByRole('button', { name: 'Plant a moss' }).click();
            const dialog = page.getByRole('dialog', { name: `Plant a moss in pot ${pot}` });
            await dialog.locator(moss).first().click();
            await expect(dialog).toBeHidden();
            await expect(page.getByTestId(`pot-${pot}`)).not.toContainText('Empty pot');
        };
        if (borrowed) await unplant(1);
        await plant(2, '[data-test^=plant-]:not([aria-disabled="true"])');
        await unplant(2);
        if (borrowed) await plant(1, `[data-test="plant-${borrowed.species}"]`);
    });
    await step('today-move-all-to-today', async () => {
        await go('/');
        await main.getByRole('button', { name: 'Move all to today' }).click();
        await expect(main.getByText('Planned for earlier days')).toHaveCount(0);
    });
    await step('done-reopen', async () => {
        await go('/done');
        await main.getByRole('checkbox', { name: 'Reopen “Water the plants”' }).click();
        await expect(main.getByText('Water the plants')).toHaveCount(0);
    });

    console.log(results.map((r) => r.join('  ')).join('\n'));
    const failed = results.filter((r) => r[1] !== 'ok');
    if (failed.length) throw new Error(`${failed.length} tour steps failed`);
};
