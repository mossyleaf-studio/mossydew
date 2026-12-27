import { expect } from '@playwright/test';
import { seedStep, seedTask } from './adhd.js';

export const LOOKS = [['en', 'classic'], ['en', 'cozy'], ['fr', 'classic'], ['fr', 'cozy']];

export async function choose(page, { language = 'en', design = 'classic', adhd = false }) {
    for (const [setting, data] of [['language', { language }], ['design', { design }], ['adhd-mode', { enabled: adhd }]]) {
        expect((await page.request.put(`/api/me/${setting}`, { data })).ok()).toBeTruthy();
    }
}

export async function open(page, path) {
    await page.goto(path);
    await page.locator('h1').first().waitFor();
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
}

export async function resize(page, width, height = 800) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise((painted) => requestAnimationFrame(() => requestAnimationFrame(painted))));
}

export const WORDS = 'Repot every delicate maidenhair fern growing along the northern balcony before winter';
export const ADDRESS = 'https://example.org/moss/identification/keys/pleurocarpous/brachythecium';
export const LISTS = ['/', '/inbox', '/upcoming', '/all', '/matrix'];

export async function seedLongRows(page) {
    const response = await page.request.post('/api/projects', { data: { name: 'Home improvements and garden', color: 'moss' } });
    expect(response.ok()).toBeTruthy();
    const projectId = (await response.json()).id;
    const parent = await seedTask(page, WORDS, { projectId, plan: 'today', quadrant: 'do_first' });
    const step = await seedStep(page, parent, 'Buy potting soil and terracotta saucers');
    expect((await page.request.post(`/api/tasks/${step}/plan`, { data: { when: 'tomorrow' } })).ok()).toBeTruthy();
    await seedTask(page, ADDRESS, { plan: 'today' });
    await seedTask(page, 'Sort the herbarium photographs taken during the autumn walk');
    await seedTask(page, 'Water the moss', { plan: 'tomorrow', quadrant: 'schedule' });
    return `/projects/${projectId}`;
}

export function rowFaults({ adhd, label = 9 }) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const found = [];
    const rows = [...document.querySelectorAll('.shell__main .task-row')].filter((row) => row.checkVisibility());
    for (const row of rows) {
        const title = row.querySelector('.task-row__title');
        const say = (fault) => found.push(`« ${title.textContent.slice(0, 20)} » ${fault}`);
        const { width } = title.getBoundingClientRect();
        if (width < 9 * rem - 0.5) say(`title is ${Math.round(width)}px wide`);
        for (const part of row.querySelectorAll('.task-row__project-name, .task-row__parent')) {
            const box = part.getBoundingClientRect();
            if (box.width < label * rem && box.height > parseFloat(getComputedStyle(part).lineHeight) * 1.5) say(`a label is squeezed to ${Math.round(box.width)}px`);
        }
        for (const icon of row.querySelectorAll('.task-row__meta svg')) {
            const box = icon.getBoundingClientRect();
            if (box.width < box.height - 0.5) say(`an icon of ${icon.closest('span, button, p').getAttribute('class')} is ${Math.round(box.width)}x${Math.round(box.height)}`);
        }
        for (const part of row.querySelectorAll('.task-row__title, .task-row__project-name, .task-row__parent')) {
            for (const node of [...part.childNodes].filter((child) => child.nodeType === Node.TEXT_NODE)) {
                for (const word of node.data.matchAll(/[^\s-]+/g)) {
                    if (word[0].startsWith('https')) continue;
                    const range = document.createRange();
                    range.setStart(node, word.index);
                    range.setEnd(node, word.index + word[0].length);
                    if (new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1) say(`splits « ${word[0]} »`);
                }
            }
        }
        const controls = [...row.querySelectorAll('button')].filter((button) => button !== title && button.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
        const boxes = [title, ...controls].map((control) => [control.getAttribute('aria-label') ?? control.className, control.getBoundingClientRect(), control]);
        for (const [name, box, control] of boxes.slice(1)) {
            if (adhd && (box.width < 2.75 * rem - 0.5 || box.height < 2.75 * rem - 0.5)) say(`${name} is ${Math.round(box.width)}x${Math.round(box.height)}`);
            control.scrollIntoView({ block: 'center' });
            const now = control.getBoundingClientRect();
            if (!control.contains(document.elementFromPoint(now.x + now.width / 2, now.y + now.height / 2))) say(`${name} cannot be tapped`);
        }
        const labels = [...row.querySelectorAll('.task-row__meta > :not(button)')];
        const still = [title, ...controls, ...labels].map((control) => [control.getAttribute('aria-label') ?? control.getAttribute('class'), control.getBoundingClientRect()]);
        const frame = row.getBoundingClientRect();
        const list = row.parentElement.getBoundingClientRect();
        if (frame.left < list.left - 0.5 || frame.right > list.right + 0.5) say('the row runs out of its list');
        for (const [name, box] of still) {
            if (box.left < frame.left - 0.5 || box.right > frame.right + 0.5 || box.top < frame.top - 0.5 || box.bottom > frame.bottom + 0.5) say(`${name} runs out of the row`);
        }
        still.forEach(([name, a], index) => still.slice(index + 1).forEach(([other, b]) => {
            if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) say(`${name} overlaps ${other}`);
        }));
    }
    return { rows: rows.length, found };
}

export const rowHeights = (page) => page.locator('.shell__main .task-row').evaluateAll((rows) => rows.map((row) => Math.round(row.getBoundingClientRect().height)));
