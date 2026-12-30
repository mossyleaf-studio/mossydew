import { existsSync, readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { measureLayout, WIDTHS } from './measure.js';

const KNOWN = new URL('./layout-known.json', import.meta.url);
const known = existsSync(KNOWN) ? JSON.parse(readFileSync(KNOWN, 'utf8')) : {};

export const SIZES = { phone: WIDTHS[0], desktop: WIDTHS.at(-1) };

const FIXES = {
    wide: 'give the widest element min-width: 0 with overflow-wrap: anywhere, or stack earlier',
    cut: 'give it min-width: 0 with overflow-wrap: anywhere',
    spills: 'give it min-width: 0 with overflow-wrap: anywhere',
    overlap: 'give it a flexible track, or stack earlier',
    collapsed: 'give its column a flexible track, or stack earlier',
    ellipsis: 'give it a title holding the full text, or let it wrap in a pop-in',
    sideways: 'let its content wrap, or stack its rows from the width of their container',
};

const describe = (fault, path, width) => `${path} at ${width}px: ${fault.kind} ${fault.element} « ${fault.text} » ${fault.detail}${fault.count > 1 ? `, ${fault.count} times` : ''}. Fix: ${FIXES[fault.kind]}.`;

const knownOn = (path) => known[path.replace(/[0-9A-HJKMNP-TV-Z]{26}/g, ':id')] ?? [];

const drawn = async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].filter((image) => image.loading !== 'lazy').map((image) => image.decode().catch(() => {})));
    await new Promise((painted) => requestAnimationFrame(() => requestAnimationFrame(painted)));
};

const stayedOn = (path) => (url) => url.pathname === new URL(path, url).pathname;

export async function openDrawn(page, path, ready = page.locator('h1').first(), arrived = stayedOn(path)) {
    const loading = new Set();
    const started = (request) => ['fetch', 'xhr'].includes(request.resourceType()) && loading.add(request);
    const ended = (request) => loading.delete(request);
    page.on('request', started).on('requestfinished', ended).on('requestfailed', ended);
    await page.goto(path);
    await expect(page).toHaveURL(arrived);
    await ready.waitFor();
    do await page.evaluate(drawn); while (loading.size > 0);
    page.off('request', started).off('requestfinished', ended).off('requestfailed', ended);
}

export async function expectCleanLayout(page, path, allowed = knownOn(path)) {
    await openDrawn(page, path);
    await expectCleanWidths(page, path, allowed);
}

export async function expectCleanWidths(page, path, allowed = knownOn(path)) {
    const matched = new Set();
    for (const viewport of WIDTHS) {
        await page.setViewportSize(viewport);
        await expect.poll(async () => (await page.evaluate(measureLayout)).flatMap((fault) => {
            const exception = allowed.find((entry) => entry.element === fault.element && entry.kind === fault.kind);
            if (!exception) return [describe(fault, path, viewport.width)];
            matched.add(exception);
            return [];
        }), { message: `layout of ${path} at ${viewport.width}px`, timeout: 5000 }).toEqual([]);
    }
    const stale = allowed.filter((entry) => !matched.has(entry)).map((entry) => `${entry.kind} ${entry.element} is no longer found on ${path}: remove it from layout-known.json`);
    expect(stale).toEqual([]);
}
