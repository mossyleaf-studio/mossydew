import { expect, test } from './test.js';
import { freshAccount } from './adhd.js';
import { unique } from './session.js';

const RING = 3;

async function send(page, method, path, data) {
    const response = await page.request[method](path, { data });
    expect(response.ok()).toBeTruthy();
    return response;
}

const measure = (page) => page.evaluate(() => {
    const main = document.querySelector('.shell__main');
    const column = document.querySelector('.shell__zones');
    const cards = [...column.querySelectorAll('.drop-zone')];
    const view = column.getBoundingClientRect();
    const box = (card) => card.getBoundingClientRect();
    column.scrollTop = 0;
    const first = box(cards[0]);
    const above = first.top - view.top;
    column.scrollTop = column.scrollHeight;
    const below = view.top + column.clientHeight - box(cards.at(-1)).bottom;
    column.scrollTop = 0;
    return {
        place: { x: first.x, width: first.width },
        before: first.left - main.getBoundingClientRect().right,
        after: view.left + column.clientWidth - first.right,
        above,
        below,
        mainScrolls: main.scrollHeight > main.clientHeight,
        zonesScroll: column.scrollHeight > column.clientHeight,
        mainBar: main.offsetWidth - main.clientWidth,
        sideways: column.scrollWidth > column.clientWidth,
    };
});

async function visit(page, path) {
    await page.goto(path);
    await expect(page.locator('.shell__main h1')).toBeVisible();
    await expect(page.locator('.drop-zone').first()).toBeVisible();
    return measure(page);
}

export function zoneSpaceTests({ scrollbarsTakeRoom }) {
    for (const design of ['classic', 'cozy']) {
        for (const width of [1280, 1920]) {
            test(`${design} at ${width}px the zones keep their space when the lists scroll`, async ({ page }) => {
                await freshAccount(page);
                await send(page, 'patch', '/api/me/settings', { design });
                await page.setViewportSize({ width, height: 700 });

                const empty = await visit(page, '/inbox');
                expect(empty).toMatchObject({ mainScrolls: false, zonesScroll: false });
                expect(empty.before).toBeGreaterThanOrEqual(16);
                expect(empty.after).toBeGreaterThanOrEqual(16);

                const { id } = await (await send(page, 'post', '/api/projects', { name: 'W'.repeat(60), color: 'berry' })).json();
                for (let index = 0; index < 12; index++) await send(page, 'post', '/api/projects', { name: unique('Zone project'), color: 'berry' });
                for (let index = 0; index < 15; index++) await send(page, 'post', '/api/tasks', { title: unique('Zone task') });
                for (let index = 0; index < 15; index++) await send(page, 'post', '/api/tasks', { title: unique('Zone task'), plan: 'today' });

                for (const path of ['/', '/inbox', `/projects/${id}`, '/upcoming']) {
                    const full = await visit(page, path);
                    expect(full).toMatchObject({ place: empty.place, before: empty.before, zonesScroll: true, sideways: false });
                    expect(full.after).toBeGreaterThanOrEqual(16);
                    expect(full.above).toBeGreaterThanOrEqual(RING);
                    expect(full.below).toBeGreaterThanOrEqual(RING);
                    if (path === '/inbox') {
                        expect(full.mainScrolls).toBe(true);
                        expect(full.mainBar > 0).toBe(scrollbarsTakeRoom);
                    }
                }
            });
        }
    }
}
