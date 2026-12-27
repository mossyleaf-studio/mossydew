import { expect, test } from './support/test.js';
import { signInFast, unique } from './support/session.js';

async function newGardener(browser, name) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const account = unique(name.toLowerCase()).replace(' ', '-');
    await signInFast(page, account, { email: `${account}@mossyleaf.test`, name });
    return page;
}

test('an invitation link makes two gardeners friends', async ({ browser }) => {
    const fern = await newGardener(browser, 'Fern');
    const ivy = await newGardener(browser, 'Ivy');

    await fern.goto('/friends');
    await fern.getByRole('button', { name: 'Create an invitation link' }).click();
    const link = await fern.locator('.friends__invite code').textContent();

    await ivy.goto(link);
    await expect(ivy.getByText('Fern invites you to be friends on MossyDew.', { exact: false })).toBeVisible();
    await ivy.getByRole('button', { name: 'Accept' }).click();
    await ivy.waitForURL('/friends');
    await expect(ivy.locator('.friends__card', { hasText: 'Fern' })).toBeVisible();

    await fern.reload();
    await expect(fern.locator('.friends__card', { hasText: 'Ivy' })).toContainText('0 XP');

    await ivy.goto(link);
    await expect(ivy.getByText('This invitation has already been used.', { exact: false })).toBeVisible();
});

test('friends reach a shared goal together', async ({ browser }) => {
    const fern = await newGardener(browser, 'Fern');
    const ivy = await newGardener(browser, 'Ivy');
    await fern.goto('/friends');
    await fern.getByRole('button', { name: 'Create an invitation link' }).click();
    await ivy.goto(await fern.locator('.friends__invite code').textContent());
    await ivy.getByRole('button', { name: 'Accept' }).click();
    await ivy.waitForURL('/friends');

    const goal = unique('Spring cleaning');
    await ivy.getByRole('button', { name: 'New goal' }).click();
    await ivy.getByRole('dialog').getByLabel('Goal').fill(goal);
    await ivy.getByRole('dialog').getByLabel('Tasks to complete together').fill('2');
    await ivy.getByRole('button', { name: 'Start the goal' }).click();
    await expect(ivy.locator('.goals__card', { hasText: goal })).toContainText('0 of 2 tasks');
    const running = ivy.getByRole('alertdialog');
    await ivy.getByRole('button', { name: `Leave “${goal}”` }).click();
    await expect(running.locator('.modal__consequence')).toHaveText('Your next tasks no longer count for it');
    await running.getByRole('button', { name: 'Cancel' }).click();

    for (const page of [fern, ivy]) {
        const task = unique('Sweep');
        await page.goto('/');
        await page.getByLabel('New task').fill(task);
        await page.getByLabel('New task').press('Enter');
        await page.locator('.shell__main .task-row', { hasText: task }).getByRole('checkbox').click();
    }
    await expect(ivy.getByTestId('toast').getByText(`Shared goal reached: “${goal}”!`, { exact: false })).toBeVisible();

    for (const page of [fern, ivy]) expect((await page.request.post('/api/achievements/seen')).ok()).toBeTruthy();
    await fern.goto('/friends');
    await expect(fern.locator('.goals__card', { hasText: goal })).toContainText('Reached');

    const confirmation = fern.getByRole('alertdialog');
    await fern.getByRole('button', { name: `Leave “${goal}”` }).click();
    await expect(confirmation).toHaveAccessibleName(`Leave “${goal}”?`);
    await expect(confirmation).toHaveAccessibleDescription('The goal stays with the others, and you cannot come back to it.');
    await expect(confirmation.getByRole('button', { name: 'Leave the goal' })).toHaveClass(/button--primary/);
    await confirmation.getByRole('button', { name: 'Leave the goal' }).click();
    await expect(fern.locator('.goals__card', { hasText: goal })).toHaveCount(0);

    await ivy.goto('/friends');
    await expect(ivy.locator('.goals__card', { hasText: goal })).toContainText('Members who left: 1');
    await expect(ivy.locator('.goals__card', { hasText: goal })).toContainText('2 of 2 tasks');
    const last = ivy.getByRole('alertdialog');
    await ivy.getByRole('button', { name: `Leave “${goal}”` }).click();
    await expect(last.locator('.modal__consequence')).toHaveText('The goal is deleted');
    await expect(last.locator('.modal__question')).toHaveText('Nobody else is in it, so it cannot be brought back.');
    await expect(last.getByRole('button', { name: 'Leave the goal' })).toHaveClass(/button--danger/);
    await last.getByRole('button', { name: 'Cancel' }).click();

    await ivy.getByRole('button', { name: 'Remove Fern from your friends' }).click();
    await expect(last).toHaveAccessibleName('Remove Fern from your friends?');
    await expect(last).toHaveAccessibleDescription('You no longer see each other’s progress Nothing else is deleted, and a new invitation link can bring them back.');
    await expect(last.getByRole('button', { name: 'Remove friend' })).toHaveClass(/button--primary/);
});

test('a goal already left elsewhere leaves the page, and another refusal keeps it', async ({ browser }) => {
    const fern = await newGardener(browser, 'Fern');
    const ivy = await newGardener(browser, 'Ivy');
    await fern.goto('/friends');
    await fern.getByRole('button', { name: 'Create an invitation link' }).click();
    await ivy.goto(await fern.locator('.friends__invite code').textContent());
    await ivy.getByRole('button', { name: 'Accept' }).click();
    await ivy.waitForURL('/friends');

    const goal = unique('Left elsewhere');
    await ivy.getByRole('button', { name: 'New goal' }).click();
    await ivy.getByRole('dialog').getByLabel('Goal').fill(goal);
    await ivy.getByRole('dialog').getByLabel('Tasks to complete together').fill('2');
    await ivy.getByRole('button', { name: 'Start the goal' }).click();
    const card = ivy.locator('.goals__card', { hasText: goal });
    await expect(card).toBeVisible();
    const leave = async () => {
        await ivy.getByRole('button', { name: `Leave “${goal}”` }).click();
        await ivy.getByRole('alertdialog').getByRole('button', { name: 'Leave the goal' }).click();
    };

    await ivy.route('**/api/goals/*/leave', (route) => route.fulfill({ status: 500, json: { detail: 'Not now.' } }));
    await leave();
    await expect(ivy.getByTestId('toast').getByText('Not now.')).toBeVisible();
    await expect(card).toBeVisible();
    await ivy.unroute('**/api/goals/*/leave');

    const [{ id }] = (await (await ivy.request.get('/api/friends')).json()).goals;
    expect((await ivy.request.post(`/api/goals/${id}/leave`)).ok()).toBeTruthy();
    await leave();

    await expect(ivy.getByTestId('toast').getByText('This shared goal no longer exists.')).toBeVisible();
    await expect(card).toHaveCount(0);
});
