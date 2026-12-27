import { expect, test } from './support/test.js';
import { row, unique } from './support/session.js';
import { MIN_TOUCH_REM, freshAccount, seedTask, touchHeight } from './support/adhd.js';
import { measureLayout } from './support/measure.js';

const SIZES = [
    { name: 'phone', phone: true, options: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'desktop', phone: false, options: { viewport: { width: 1440, height: 900 }, hasTouch: false } },
];
const WIDTHS = [390, 820, 1024, 1180, 1280, 1440];

const button = (page, name) => page.getByRole('button', { name, exact: true });
const pill = (page) => page.getByTestId('brain-dump');
const headerButtons = (page) => page.locator('.page-header__actions button:visible');
const dialog = (page) => page.getByRole('dialog', { name: 'Brain dump' });
const thoughts = (page) => dialog(page).getByRole('textbox', { name: 'Your thoughts' });
const follow = (page, path) => page.locator(`a[href="${path}"]:visible`).first().click();

for (const { name, phone, options } of SIZES) {
    test.describe(name, () => {
        test.use(options);
        const press = (locator) => (options.hasTouch ? locator.tap() : locator.click());

        async function dumpAndSort(page, lines) {
            await press(button(page, 'Brain dump'));
            await expect(thoughts(page)).toBeFocused();
            await thoughts(page).fill(lines.join('\n'));
            await press(dialog(page).getByRole('button', { name: `Save ${lines.length} thoughts` }));
            await expect(dialog(page)).toContainText(`${lines.length} thoughts saved to the inbox.`);
            const sortNow = dialog(page).getByRole('button', { name: 'Sort them now' });
            await expect(sortNow).toBeFocused();
            await press(sortNow);
            await expect(page).toHaveURL(/\/inbox\/sort$/);
            for (const [index, line] of lines.entries()) {
                await expect(page.getByTestId('sort-progress')).toHaveText(`${index + 1} of ${lines.length}`);
                await expect(page.getByTestId('sort-card').getByRole('heading')).toHaveText(line);
                await expect(page.getByText('How long will it take?')).toHaveCount(0);
                await press(page.getByRole('button', { name: /^Someday/ }));
            }
            await expect(page.getByText('All sorted', { exact: true })).toBeVisible();
        }

        test('with ADHD mode off, thoughts dumped from Today and the Inbox are sorted right away', async ({ page }) => {
            await freshAccount(page);
            await seedTask(page, 'Old one');
            await seedTask(page, 'Planned one', { plan: 'today' });

            for (const [path, actions, lines] of [
                ['/', ['Select', 'Brain dump'], ['Call the vet', 'Buy stamps', 'Reply to Sam']],
                ['/inbox', ['Select', 'Sort one at a time', 'Brain dump'], ['Water the moss', 'Book the train']],
            ]) {
                await page.goto(path);
                await expect(headerButtons(page)).toHaveText(phone ? actions.slice(0, -1) : actions, { useInnerText: true });
                await expect(pill(page)).toBeVisible({ visible: phone });
                await expect(button(page, 'Brain dump')).toHaveCount(1);
                await expect(button(page, 'Low energy today')).toHaveCount(0);
                expect(await touchHeight(page, button(page, 'Brain dump'))).toBeGreaterThanOrEqual(MIN_TOUCH_REM - 0.01);
                await dumpAndSort(page, lines);
            }

            await press(button(page, 'Back to the inbox'));
            await expect(page.locator('.shell__main .task-row')).toContainText(['Old one', 'Call the vet', 'Buy stamps', 'Reply to Sam', 'Water the moss', 'Book the train']);
        });

        test('keeps the draft, returns focus, steps aside for select mode and stays off other pages', async ({ page }) => {
            await freshAccount(page);
            await seedTask(page, 'Planned one', { plan: 'today' });
            const project = await (await page.request.post('/api/projects', { data: { name: 'Garden', color: 'berry' } })).json();
            await page.goto('/');

            await button(page, 'Brain dump').press('Enter');
            await thoughts(page).fill('Half a thought');
            await page.keyboard.press('Escape');
            await expect(dialog(page)).toBeHidden();
            await expect(button(page, 'Brain dump')).toBeFocused();
            await follow(page, '/inbox');
            await expect(page.getByRole('heading', { level: 1, name: 'Inbox' })).toBeVisible();
            await press(button(page, 'Brain dump'));
            await expect(thoughts(page)).toHaveValue('Half a thought');
            await press(dialog(page).getByRole('button', { name: 'Cancel' }));

            await follow(page, '/');
            await press(button(page, 'Select'));
            await expect(button(page, 'Brain dump')).toHaveCount(phone ? 0 : 1);
            await press(button(page, 'Cancel'));
            await expect(button(page, 'Brain dump')).toBeVisible();

            for (const [path, title] of [['/upcoming', 'Upcoming'], ['/matrix', 'Matrix'], ['/all', 'All tasks'], [`/projects/${project.id}`, 'Garden']]) {
                await page.goto(path);
                await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
                await expect(button(page, 'Brain dump')).toHaveCount(0);
            }
        });

        test('Later leaves the new tasks in an inbox that was empty', async ({ page }) => {
            await freshAccount(page);
            await page.goto('/inbox');
            await expect(page.getByText('Your inbox is empty')).toBeVisible();
            await expect(page.locator('.page-header__actions')).toHaveCSS('display', phone ? 'none' : 'flex');

            await press(button(page, 'Brain dump'));
            await thoughts(page).fill('One\nTwo');
            await press(dialog(page).getByRole('button', { name: 'Save 2 thoughts' }));
            await press(dialog(page).getByRole('button', { name: 'Later' }));

            await expect(row(page, 'Two')).toBeVisible();
            await expect(button(page, 'Sort one at a time')).toBeVisible();
        });
    });
}

test('on a phone the pill covers nothing at the end of a long list', async ({ page }) => {
    await page.setViewportSize(SIZES[0].options.viewport);
    await freshAccount(page);
    for (let index = 1; index <= 14; index += 1) await seedTask(page, `Line ${index}`);
    await page.goto('/inbox');
    await expect(row(page, 'Line 14')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(async () => (await pill(page).boundingBox()).y - await page.locator('.shell__main .task-row').last().evaluate((element) => element.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
});

for (const [language, design] of [['en', 'classic'], ['en', 'cozy'], ['fr', 'classic'], ['fr', 'cozy']]) {
    test(`with ADHD mode off, Today and the Inbox fit every width (${language}, ${design})`, async ({ page }) => {
        await freshAccount(page);
        expect((await page.request.patch('/api/me/settings', { data: { language } })).ok()).toBeTruthy();
        expect((await page.request.patch('/api/me/settings', { data: { design } })).ok()).toBeTruthy();
        await seedTask(page, 'A rather long thought about repotting every single fern', { plan: 'today' });
        await seedTask(page, 'Loose thought');

        for (const path of ['/', '/inbox']) {
            await page.goto(path);
            await expect(page.locator('.task-row').first()).toBeVisible();
            for (const width of WIDTHS) {
                await page.setViewportSize({ width, height: 900 });
                await expect.poll(() => page.evaluate(measureLayout), { message: `${path} at ${width}px` }).toEqual([]);
            }
        }
    });
}
