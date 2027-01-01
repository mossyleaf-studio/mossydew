import { expect } from '@playwright/test';
import { row, signInFast, unique } from './session.js';

export async function freshAccount(page) {
    const account = unique('focus').replace(' ', '-');
    await signInFast(page, account, { email: `${account}@mossyleaf.test`, name: 'Ada' });
}

export async function switchAdhdOn(page) {
    await page.goto('/settings');
    const saved = page.waitForResponse((response) => response.url().endsWith('/api/me/settings'));
    await page.getByRole('switch', { name: 'ADHD mode' }).click();
    await saved;
    const intro = page.getByRole('dialog', { name: 'ADHD mode is on' });
    await intro.getByRole('button', { name: 'Got it' }).click();
    await expect(intro).toBeHidden();
}

export const parisDay = (offset) => {
    const [year, month, date] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()).split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, date + offset)).toISOString().slice(0, 10);
};

export async function seedCardFirst(page) {
    const response = await page.request.post('/api/tasks', { data: { title: unique('Card first'), plan: 'today', quadrant: 'do_first', dueOn: parisDay(0) } });
    expect(response.ok()).toBeTruthy();
}

export async function newProject(page, name) {
    await page.locator('.shell__rail').getByRole('button', { name: 'New project' }).click();
    await page.getByRole('dialog').getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Create project' }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

export async function newTask(page, title) {
    const created = page.waitForResponse((response) => response.url().endsWith('/api/tasks') && response.request().method() === 'POST');
    await page.getByLabel('New task').fill(title);
    await page.getByLabel('New task').press('Enter');
    const { data } = await (await created).json();
    await expect(row(page, title)).toBeVisible();
    return data.id;
}

export async function addStep(page, parent, step) {
    await row(page, parent).getByRole('button', { name: `More actions for “${parent}”` }).click();
    await page.getByRole('menuitem', { name: 'Add a subtask' }).click();
    await page.getByLabel('New subtask').fill(step);
    await page.getByLabel('New subtask').press('Enter');
    await expect(page.locator('.task-list__subtasks .task-row', { hasText: step })).toBeVisible();
    await page.getByLabel('New subtask').press('Escape');
}

export async function openFocus(page, title) {
    await row(page, title).getByRole('button', { name: `More actions for “${title}”` }).click();
    await page.getByRole('menuitem', { name: 'Focus' }).click();
}

export async function dismissCelebration(page) {
    const celebration = page.getByRole('dialog', { name: 'New achievement' });
    await expect(celebration).toBeVisible();
    await celebration.getByRole('button', { name: 'Continue' }).click();
    await expect(celebration).toBeHidden();
}

export const MIN_TOUCH_REM = 2.75;
export const touchHeight = async (page, locator) => {
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    return (await locator.evaluate((element) => element.offsetHeight)) / rem;
};

export async function seedTask(page, title, data = {}) {
    const response = await page.request.post('/api/tasks', { data: { title, ...data } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id;
}

export const seedStep = async (page, parentId, title) => (await (await page.request.post(`/api/tasks/${parentId}/subtasks`, { data: { title } })).json()).id;

export const buttonsAfterH1 = (page) => page.evaluate(() => {
    const h1 = document.querySelector('.focus h1');
    return [...document.querySelectorAll('.focus button:not([role], .task-menu__trigger)')]
        .filter((button) => h1.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING)
        .map((button) => button.textContent.trim());
});

export async function warmUp(page) {
    const id = await seedTask(page, unique('Warm up'), { plan: 'today' });
    expect((await page.request.post(`/api/tasks/${id}/complete`)).ok()).toBeTruthy();
    expect((await page.request.post('/api/achievements/seen')).ok()).toBeTruthy();
}
