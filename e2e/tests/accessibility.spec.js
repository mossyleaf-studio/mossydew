import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './support/test.js';
import { seedTask, switchAdhdOn } from './support/adhd.js';
import { authenticate, DEMO, row, unique } from './support/session.js';
import { openDrawn } from './support/layout.js';
import { PAGES } from './support/pages.js';
import { expectAccessible, settle } from './support/accessibility.js';

const LOOKS = {
    classic: { design: 'classic', background: '#f5f5f3', accent: '#5b7f3a' },
    cozy: { design: 'cozy', background: '#f5f5f3', accent: '#5b7f3a' },
    night: { design: 'classic', background: '#1d201b', accent: '#93bb6c' },
};

const THEMES = {
    moss: { background: '#f5f5f3', accent: '#5b7f3a' },
    terracotta: { background: '#f7f2ec', accent: '#b0532c' },
    fjord: { background: '#eef2f5', accent: '#2f6a8f' },
    plum: { background: '#f6f2f6', accent: '#7a4d84' },
    night: { background: '#1d201b', accent: '#93bb6c' },
};

async function send(page, method, url, data = {}) {
    const response = await page.request[method](url, { data });
    expect(response.ok(), `${url} answered ${response.status()}`).toBeTruthy();
    return response.status() === 204 ? null : response.json();
}

async function signInLooking(page, look) {
    await authenticate(page, DEMO.account);
    const { design, background, accent } = LOOKS[look];
    await send(page, 'patch', '/api/me/settings', { theme: { background, accent }, design });
}

async function invite(page) {
    const account = unique('friend').replace(' ', '-');
    await authenticate(page, account, { email: `${account}@mossyleaf.test`, name: 'Fern' });
    const { token } = await send(page, 'post', '/api/friends/invites');
    await page.context().clearCookies();
    return token;
}

async function seedProjectTask(page) {
    const project = await send(page, 'post', '/api/projects', { name: unique('Shed'), color: 'moss' });
    const title = unique('Oil the shears');
    const id = await seedTask(page, title, { projectId: project.id });
    await send(page, 'post', `/api/tasks/${id}/subtasks`, { title: 'Find the oil' });
    return { project, title, id };
}

const dialog = (page) => page.getByRole('dialog');

async function openEditor(page) {
    const { title } = await seedProjectTask(page);
    await page.goto('/all');
    await row(page, title).getByRole('button', { name: title, exact: true }).click();
    await expect(dialog(page).getByRole('combobox', { name: /project/i })).toBeVisible();
}

async function openGoal(page, look) {
    const token = await invite(page);
    await signInLooking(page, look);
    await send(page, 'post', `/api/friends/invites/${token}/accept`);
    await openDrawn(page, '/friends');
    await page.getByRole('button', { name: 'New goal' }).click();
    await expect(dialog(page)).toBeVisible();
}

const DIALOGS = {
    'the task row menu': async (page) => {
        const { title } = await seedProjectTask(page);
        await page.goto('/all');
        await row(page, title).getByRole('button', { name: `More actions for “${title}”` }).click();
        await expect(page.getByRole('menu')).toBeVisible();
    },
    'the task editor': openEditor,
    'the project list of the task editor': async (page) => {
        await openEditor(page);
        await dialog(page).getByRole('combobox', { name: /project/i }).click();
        await expect(page.getByRole('listbox')).toBeVisible();
    },
    'the delete task confirmation': async (page) => {
        await openEditor(page);
        await dialog(page).getByRole('button', { name: 'Delete' }).click();
        await expect(page.getByRole('alertdialog')).toBeVisible();
    },
    'the Move menu of the selection bar': async (page) => {
        const { title } = await seedProjectTask(page);
        await page.goto('/all');
        await row(page, title).focus();
        await page.keyboard.press('x');
        await page.getByRole('toolbar').getByRole('button', { name: 'Move' }).click();
        await expect(page.getByRole('menu')).toBeVisible();
    },
    'the project editor': async (page) => {
        const { project } = await seedProjectTask(page);
        await openDrawn(page, `/projects/${project.id}`);
        await page.getByRole('button', { name: 'Edit project' }).click();
        await expect(dialog(page)).toBeVisible();
    },
    'the goal dialog': openGoal,
    'the calendar of the goal dialog': async (page, look) => {
        await openGoal(page, look);
        await dialog(page).getByRole('button', { name: 'Open the calendar' }).click();
        await expect(page.locator('.date-field__content')).toBeVisible();
    },
    'the brain dump': async (page) => {
        await openDrawn(page, '/inbox');
        await page.getByRole('button', { name: 'Brain dump', exact: true }).click();
        await expect(dialog(page)).toBeVisible();
    },
    'the plant dialog': async (page) => {
        await openDrawn(page, '/greenhouse');
        await page.getByTestId('pot-1').getByRole('button', { name: /^(Plant a moss|Change)$/ }).click();
        await expect(dialog(page)).toBeVisible();
    },
    'the stuck sheet': async (page) => {
        await switchAdhdOn(page);
        const id = await seedTask(page, unique('Repot'));
        await openDrawn(page, `/focus/${id}`);
        await page.getByRole('button', { name: "I'm stuck" }).click();
        await expect(dialog(page)).toBeVisible();
    },
    'the phone navigation drawer': async (page) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await openDrawn(page, '/');
        await page.locator('.shell__tabs').getByRole('button', { name: 'Menu' }).click();
        await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible();
    },
};

for (const look of Object.keys(LOOKS)) {
    for (const path of PAGES) {
        test(`no accessibility fault on ${path}, ${look}`, async ({ page }) => {
            await signInLooking(page, look);
            await openDrawn(page, path);
            await expectAccessible(page, path, look);
        });
    }

    test(`no accessibility fault on a project page, ${look}`, async ({ page }) => {
        await signInLooking(page, look);
        const { project } = await seedProjectTask(page);
        await openDrawn(page, `/projects/${project.id}`);
        await expectAccessible(page, '/projects/:id', look);
    });

    test(`no accessibility fault on a task in Focus, ${look}`, async ({ page }) => {
        await signInLooking(page, look);
        await switchAdhdOn(page);
        const id = await seedTask(page, unique('Repot'));
        await openDrawn(page, `/focus/${id}`);
        await expectAccessible(page, '/focus/:id', look);
    });

    test(`no accessibility fault on a friend invitation, ${look}`, async ({ page }) => {
        const token = await invite(page);
        await signInLooking(page, look);
        await openDrawn(page, `/friends/join/${token}`);
        await expectAccessible(page, '/friends/join/:token', look);
    });

    test(`no accessibility fault on the not-found page, ${look}`, async ({ page }) => {
        await signInLooking(page, look);
        await openDrawn(page, '/nowhere', page.locator('#main .page a'));
        await expectAccessible(page, 'the not-found page', look);
    });

    for (const [name, open] of Object.entries(DIALOGS)) {
        test(`no accessibility fault in ${name}, ${look}`, async ({ page }) => {
            await signInLooking(page, look);
            await open(page, look);
            await expectAccessible(page, name, look);
        });
    }
}

for (const [theme, colors] of Object.entries(THEMES)) {
    for (const design of ['classic', 'cozy']) {
        test(`the quadrant names and descriptions are readable whichever is selected, ${theme}, ${design}`, async ({ page }) => {
            await authenticate(page, DEMO.account);
            await send(page, 'patch', '/api/me/settings', { theme: colors, design });
            await openEditor(page);
            const choices = dialog(page).locator('.quadrant-picker').getByRole('radio');
            await expect(choices).toHaveCount(5);
            for (const choice of await choices.all()) {
                await choice.click();
                await expect(choice).toBeChecked();
                await page.mouse.move(0, 0);
                await settle(page);
                const { violations } = await new AxeBuilder({ page }).include('.quadrant-picker__name').include('.quadrant-picker__plain').withRules(['color-contrast']).analyze();
                expect(violations.flatMap(({ nodes }) => nodes.map((node) => node.any[0]?.message))).toEqual([]);
            }
        });
    }
}

async function focusRing(page, selector) {
    const target = page.locator(selector);
    await expect(target.first()).toBeVisible();
    let presses = 0;
    do {
        await page.keyboard.press('Tab');
    } while (++presses < 60 && !(await target.evaluateAll((elements) => elements.includes(document.activeElement))));
    await settle(page);
    return page.evaluate((wanted) => {
        const element = document.activeElement;
        if (!element.matches(wanted)) return null;
        const context = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
        const rgba = (color) => {
            context.clearRect(0, 0, 1, 1);
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
            return context.getImageData(0, 0, 1, 1).data;
        };
        const luminance = (color) => {
            const [red, green, blue] = [...rgba(color)].map((value) => {
                const channel = value / 255;
                return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
        };
        let around = element.parentElement;
        while (rgba(getComputedStyle(around).backgroundColor)[3] === 0) around = around.parentElement;
        const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(element);
        const [low, high] = [luminance(outlineColor), luminance(getComputedStyle(around).backgroundColor)].sort((a, b) => a - b);
        return { style: outlineStyle, width: parseFloat(outlineWidth), contrast: (high + 0.05) / (low + 0.05) };
    }, selector);
}

function expectVisibleRing(ring) {
    expect(ring).toMatchObject({ style: 'solid' });
    expect(ring.width).toBeGreaterThanOrEqual(2);
    expect(ring.contrast).toBeGreaterThanOrEqual(3);
}

for (const [theme, colors] of Object.entries(THEMES)) {
    for (const design of ['classic', 'cozy']) {
        test(`the keyboard focus of a chip and an option card is easy to see, ${theme}, ${design}`, async ({ page }) => {
            await authenticate(page, DEMO.account);
            await send(page, 'patch', '/api/me/settings', { theme: colors, design });
            await switchAdhdOn(page);
            await openEditor(page);
            expectVisibleRing(await focusRing(page, '.duration-chips__chip'));
            const id = await seedTask(page, unique('Repot'));
            await openDrawn(page, `/focus/${id}`);
            await page.getByRole('button', { name: "I'm stuck" }).click();
            expectVisibleRing(await focusRing(page, '.stuck-sheet__option'));
        });
    }
}

test('no accessibility fault on the sign-in error page', async ({ page }) => {
    await page.goto('/login/check?error=access_denied');
    await expect(page.getByRole('alert')).toBeVisible();
    await expectAccessible(page, 'the sign-in error page', 'classic');
});

test('a planted fault fails the check', async ({ page }) => {
    await authenticate(page, DEMO.account);
    await openDrawn(page, '/credits');
    await page.evaluate(() => document.querySelector('#main').append(document.createElement('button')));
    await expect(expectAccessible(page, '/credits', 'classic', [])).rejects.toThrow('button-name');
});

test('a faint text below the fold fails the check', async ({ page }) => {
    await authenticate(page, DEMO.account);
    await openDrawn(page, '/credits');
    await page.evaluate(() => {
        const text = Object.assign(document.createElement('p'), { textContent: 'Faint text' });
        text.style.cssText = 'color: #ddd; margin-top: 2000px';
        document.querySelector('#main').append(text);
    });
    await expect(expectAccessible(page, '/credits', 'classic', [])).rejects.toThrow('color-contrast');
});

test('a listed fault that is gone fails the check', async ({ page }) => {
    await authenticate(page, DEMO.account);
    await openDrawn(page, '/credits');
    const listed = [{ rule: 'button-name', element: '.gone', reason: 'planted', on: ['/credits'] }];
    await expect(expectAccessible(page, '/credits', 'classic', listed)).rejects.toThrow('remove it from accessibility-known.json');
});

test('selects are named by the label of their field', async ({ page }) => {
    await authenticate(page, DEMO.account);
    await openDrawn(page, '/settings');
    const zone = page.getByRole('combobox', { name: /time zone/i });
    await expect(page.getByRole('combobox', { name: /language/i })).toContainText('English');
    await zone.click();
    await page.getByRole('option', { name: 'UTC', exact: true }).click();
    await expect(zone).toContainText('UTC');

    await openEditor(page);
    await expect(dialog(page).getByRole('combobox', { name: /repeat/i })).toBeVisible();
});
