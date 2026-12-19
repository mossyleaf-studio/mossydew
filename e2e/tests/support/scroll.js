import { expect } from '@playwright/test';
import { unique } from './session.js';

export async function seedProjects(page, count = 20) {
    const ids = [];
    for (let index = 0; index < count; index++) {
        const response = await page.request.post('/api/projects', { data: { name: unique(`Project ${index}`), color: 'berry' } });
        expect(response.ok()).toBeTruthy();
        ids.push((await response.json()).id);
    }
    return ids;
}

export async function seedTasks(page, count, data) {
    const responses = await Promise.all(
        Array.from({ length: count }, (_, index) => page.request.post('/api/tasks', { data: { title: unique(`Task ${index}`), ...data(index) } })),
    );
    for (const response of responses) {
        expect(response.ok()).toBeTruthy();
    }
}

export async function adhdOn(page) {
    expect((await page.request.patch('/api/me/settings', { data: { adhdMode: true } })).ok()).toBeTruthy();
}

export const rail = (page) => page.locator('.shell__rail');
export const main = (page) => page.locator('#main');
export const scrollTop = (locator) => locator.evaluate((element) => element.scrollTop);

export async function wheelOver(page, locator, deltaY = 4000) {
    const box = await locator.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, deltaY);
}

export async function expectRailScrollsAlone(page) {
    expect(await rail(page).evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
    const before = await scrollTop(main(page));
    await wheelOver(page, rail(page));
    await expect(rail(page).locator('.nav-menu__link--project').last()).toBeInViewport();
    await expect(rail(page).getByRole('link', { name: 'Settings', exact: true })).toBeInViewport();
    expect(await scrollTop(main(page))).toBe(before);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
}

export async function expectMainScrollsAlone(page) {
    await rail(page).evaluate((element) => element.scrollTo(0, 0));
    await expect(async () => {
        await wheelOver(page, main(page));
        await expect(page.locator('.shell__main .task-row').last()).toBeInViewport({ timeout: 1000 });
    }).toPass();
    await expect(rail(page).getByRole('link', { name: 'Today', exact: true })).toBeInViewport();
    expect(await scrollTop(rail(page))).toBe(0);
}
