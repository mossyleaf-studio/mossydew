import { expect, test } from './support/test.js';
import { row, signIn, unique } from './support/session.js';

const backupFile = (backup) => ({ name: 'super-productivity.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });

test.beforeEach(async ({ page }) => {
    await signIn(page);
});

test('a Super Productivity backup brings its projects and quadrants, once', async ({ page }) => {
    const project = unique('Musique');
    const task = unique('Mix the single');
    const id = unique('sp').replace(' ', '-');
    const backup = {
        task: { ids: [id], entities: { [id]: { id, title: task, isDone: false, projectId: 'music', tagIds: ['EM_URGENT', 'EM_IMPORTANT'], subTaskIds: [] } } },
        project: { ids: ['music'], entities: { music: { id: 'music', title: project } } },
        archiveYoung: { task: { ids: [], entities: {} } },
    };
    const file = backupFile(backup);

    await page.locator('.shell__rail').getByRole('link', { name: 'Settings' }).click();
    await page.locator('input[type="file"]').setInputFiles(file);
    await expect(page.getByTestId('toast').getByText('Imported: 1 · New projects: 1 · Already there: 0')).toBeVisible();

    await page.locator('input[type="file"]').setInputFiles(file);
    await expect(page.getByTestId('toast').getByText('Imported: 0 · New projects: 0 · Already there: 1')).toBeVisible();

    await page.locator('.shell__rail').getByRole('link', { name: project }).click();
    await expect(row(page, task)).toBeVisible();
    await page.locator('.shell__rail').getByRole('link', { name: 'Tasks', exact: true }).click();
    await expect(page.locator('.matrix__zone--do_first', { hasText: task })).toBeVisible();
});

test('an import says it is running and cannot be started again', async ({ page }) => {
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route('**/api/imports/super-productivity', async (route) => {
        await held;
        await route.continue();
    });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/settings');
    await page.locator('input[type="file"]').setInputFiles(backupFile({ task: { entities: {} } }));

    const running = page.getByRole('button', { name: 'Import in progress…' });
    await expect(running).toBeDisabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    release();
    await expect(page.getByRole('button', { name: 'Choose a backup file…' })).toBeEnabled();
});

for (const [name, backup, message, requests] of [
    ['too many open tasks', { task: { entities: Object.fromEntries(Array.from({ length: 5001 }, (_, i) => [`t${i}`, { title: `Task ${i}` }])) } }, 'Up to 5,000 open tasks in one import.', 1],
    ['a file holding only null', null, 'This file is not a Super Productivity backup.', 0],
    ['a body over 16 MiB', { task: { entities: { big: { title: 'Big', notes: 'a'.repeat(20 * 1024 * 1024) } } } }, 'This is too large to send: the limit is 16 MiB.', 0],
]) {
    test(`Settings shows why it refuses ${name}`, async ({ page }) => {
        let sent = 0;
        page.on('request', (request) => {
            if (request.url().endsWith('/api/imports/super-productivity')) sent += 1;
        });
        await page.goto('/settings');
        await page.locator('input[type="file"]').setInputFiles(backupFile(backup));
        await expect(page.getByTestId('toast').getByText(message)).toBeVisible();
        await expect(page.getByRole('button', { name: 'Choose a backup file…' })).toBeEnabled();
        expect(sent).toBe(requests);
    });
}
