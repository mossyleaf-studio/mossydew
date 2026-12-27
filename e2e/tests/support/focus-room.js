import { expect } from '@playwright/test';
import { freshAccount, seedStep, seedTask } from './adhd.js';
import { adhdOn, seedTasks } from './scroll.js';

const stopAt = (page) => page.evaluate(async () => {
    await new Promise((settled) => requestAnimationFrame(() => requestAnimationFrame(settled)));
    const element = document.activeElement;
    const box = element.getBoundingClientRect();
    const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect();
    const [tabs, bar, pill] = ['.shell__tabs', '.bulk-bar', '.brain-dump--floating'].map(rect);
    const floating = Boolean(element.closest('.shell__tabs, .bulk-bar, .brain-dump--floating'));
    const hidden = [];
    if (!floating && element.closest('.shell__main')) {
        if (tabs?.height && box.bottom > tabs.top + 0.5) hidden.push('tab bar');
        if (bar && box.bottom > bar.top + 0.5) hidden.push('selection bar');
        if (pill?.height && box.left < pill.right && box.right > pill.left && box.top < pill.bottom && box.bottom > pill.top) hidden.push('pill');
    }
    const stuck = element === window.lastStop;
    window.lastStop = element;
    return {
        name: element.getAttribute('aria-label') || element.textContent.trim().slice(0, 40) || element.tagName,
        row: element.closest('.task-row')?.dataset.task ?? null,
        skip: element.matches('.shell__skip'),
        floating,
        stuck,
        hidden,
        scrolled: window.scrollY + document.getElementById('main').scrollTop,
    };
});

export async function walk(page, key, done) {
    const stops = [];
    while (stops.length < 400 && !done(stops.at(-1), stops)) {
        const before = await page.evaluate(() => window.scrollY + document.getElementById('main').scrollTop);
        await page.keyboard.press(key);
        const stop = await stopAt(page);
        stops.push({ ...stop, moved: stop.scrolled - before });
        if (stop.name === 'Add to today' && !stops.at(-1).moved) await expect(page.locator(':focus')).toHaveAttribute('data-state', /open/);
    }
    expect(stops.length, 'the walk reaches its end').toBeLessThan(400);
    expect(stops.filter((stop) => stop.stuck).map((stop) => stop.name), `${key} moves on`).toEqual([]);
    expect(stops.filter((stop) => stop.hidden.length).map((stop) => `${stop.name}: ${stop.hidden}`), `${key} stays visible`).toEqual([]);
    expect(stops.filter((stop) => stop.floating && stop.moved).map((stop) => stop.name), `${key} on a floating control`).toEqual([]);
    return stops;
}

const rowsReached = (stops) => new Set(stops.map((stop) => stop.row).filter(Boolean)).size;

export async function longInbox(page) {
    await seedTasks(page, 20, () => ({}));
    await page.goto('/inbox');
    await expect(page.locator('.shell__main .task-row')).toHaveCount(20);
}

export async function walkRowsBothWays(page, keys = ['Tab', 'Shift+Tab']) {
    await page.locator('.shell__main .task-row').first().focus();
    for (const key of keys) {
        const stops = await walk(page, key, (stop, all) => rowsReached(all) === 20 && !stop.row);
        expect(rowsReached(stops)).toBe(20);
    }
}

export async function walkRowsWithSelectionBar(page) {
    await longInbox(page);
    await page.locator('.shell__main .task-row__title').first().click({ modifiers: ['ControlOrMeta'] });
    await expect(page.locator('.bulk-bar')).toBeVisible();
    await page.locator('.shell__main .task-row').first().focus();
    const stops = await walk(page, 'Tab', (stop) => stop?.name === 'Deselect all');
    expect(rowsReached(stops)).toBe(20);
}

export async function frenchCozyToday(page) {
    await freshAccount(page);
    expect((await page.request.patch('/api/me/settings', { data: { language: 'fr' } })).ok()).toBeTruthy();
    expect((await page.request.patch('/api/me/settings', { data: { design: 'cozy' } })).ok()).toBeTruthy();
    await adhdOn(page);
    await seedStep(page, await seedTask(page, 'Repot the fern', { plan: 'today', quadrant: 'do_first' }), 'Buy soil');
    await seedTasks(page, 4, () => ({ plan: 'today', quadrant: 'eliminate' }));
}

export async function walkTodayBothWays(page) {
    await page.goto('/');
    const card = ['Proposer une autre tâche', 'Étape faite'];
    await expect(page.getByRole('button', { name: card[0] })).toBeVisible();
    await page.locator('h1').click();
    const forward = await walk(page, 'Tab', (stop) => stop?.name === 'Menu');
    expect(forward.map((stop) => stop.name)).toEqual(expect.arrayContaining(card));
    const back = await walk(page, 'Shift+Tab', (stop) => stop?.skip);
    expect(back.map((stop) => stop.name)).toEqual(expect.arrayContaining(card));
}

export const tabbingScrollPadding = (page) => page.evaluate(() => {
    document.documentElement.toggleAttribute('data-tabbing', true);
    return getComputedStyle(document.documentElement).scrollPaddingBottom;
});
