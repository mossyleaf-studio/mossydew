export default async ({ page, expect, sql, base, main, go, row, setSwitch, step }) => {
    await step('adhd-switch-on-with-intro', async () => {
        expect(sql(`select settings->>'adhdMode' from app_user where account_id = 'demo'`)).toBe('false');
        await go('/settings');
        await expect(page.getByRole('switch', { name: 'ADHD mode' })).not.toBeChecked();
        await setSwitch('ADHD mode', true);
        const dialog = page.getByRole('dialog', { name: 'ADHD mode is on' });
        for (const lead of ['Next up', 'Focus', 'A lighter day', 'No guilt']) await expect(dialog.getByText(lead, { exact: true })).toBeVisible();
        await dialog.getByRole('button', { name: 'Got it' }).click();
        await expect(page.locator('html')).toHaveAttribute('data-adhd', 'on');
        expect(sql(`select settings->>'adhdMode' from app_user where account_id = 'demo'`)).toBe('true');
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
        await next.getByRole('button', { name: `More actions for “${title}”` }).click();
        await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
        await expect(page.getByRole('menuitem', { name: 'Focus' })).toHaveCount(0);
        await page.keyboard.press('Escape');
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
        await page.getByRole('button', { name: /^More actions for/ }).click();
        await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
        await page.keyboard.press('Escape');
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
        const completed = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/complete'));
        await page.getByRole('button', { name: 'Done' }).first().click();
        await expect(page.getByText(/is done$/)).toBeVisible();
        await completed;
        await expect(page.getByRole('link', { name: 'Back to Today' }).or(page.getByRole('button', { name: 'Back to Today' }))).toBeVisible();
    });
    await step('adhd-focus-missing-task', async () => {
        await go('/focus/01J00000000000000000000000');
        await expect(page.getByText("This task isn't here any more")).toBeVisible();
    });
    await step('adhd-switch-off', async () => {
        await setSwitch('ADHD mode', false);
        await expect(page.getByRole('switch', { name: 'ADHD mode' })).not.toBeChecked();
        await expect(page.locator('html')).not.toHaveAttribute('data-adhd');
        expect(sql(`select settings->>'adhdMode' from app_user where account_id = 'demo'`)).toBe('false');
    });
};
