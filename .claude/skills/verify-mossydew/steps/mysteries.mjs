export default async ({ page, expect, main, go, row, heading, setSwitch, step }) => {
    await step('mysteries-off-state', async () => {
        await go('/mysteries');
        await expect(main.getByText('Moss Mysteries is off, so completed tasks reveal no clues.')).toBeVisible();
        await expect(main.getByRole('link', { name: 'Turn it on in Settings' }).or(main.getByRole('button', { name: 'Turn it on in Settings' }))).toBeVisible();
    });
    await step('mysteries-case', async () => {
        await setSwitch('Moss Mysteries', true);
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
        await setSwitch('Moss Mysteries', false);
        await go('/mysteries');
        await expect(page.getByTestId('mysteries-off').or(main.getByText('Moss Mysteries is off'))).toBeVisible();
    });
};
