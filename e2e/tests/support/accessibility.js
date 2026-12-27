import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const known = JSON.parse(readFileSync(new URL('./accessibility-known.json', import.meta.url), 'utf8'));

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const IMPACTS = ['serious', 'critical'];

export const settle = (page) => page.evaluate(async () => {
    const running = () => document.getAnimations().filter((animation) => animation.playState === 'running' && animation.effect.getComputedTiming().endTime !== Infinity);
    while (running().length > 0) {
        await Promise.allSettled(running().map((animation) => animation.finished));
    }
});

export async function expectAccessible(page, scan, look, listed = known) {
    await page.setViewportSize({ width: page.viewportSize().width, height: 6000 });
    await settle(page);
    const { violations } = await new AxeBuilder({ page }).setLegacyMode().withTags(TAGS).analyze();
    const entries = listed.filter((entry) => entry.on.includes(scan) && (entry.looks ?? [look]).includes(look));
    const matched = new Set();
    const unexpected = [];
    for (const { id, impact, nodes } of violations) {
        if (!IMPACTS.includes(impact)) continue;
        for (const node of nodes) {
            const target = node.target.join(' ');
            const element = page.locator(target).first();
            const excused = [];
            for (const entry of entries.filter((one) => one.rule === id)) {
                if (await element.evaluate((found, selector) => found.matches(selector), entry.element)) excused.push(entry);
            }
            excused.forEach((entry) => matched.add(entry));
            if (excused.length === 0) unexpected.push(`${scan}, ${look}: ${id} on ${target} ${node.html.slice(0, 160)} ${node.any[0]?.message ?? ''}`);
        }
    }
    const stale = entries.filter((entry) => !matched.has(entry))
        .map((entry) => `${entry.rule} on ${entry.element} is no longer found on ${scan}, ${look}: remove it from accessibility-known.json`);
    expect({ unexpected, stale }, `accessibility of ${scan}, ${look}`).toEqual({ unexpected: [], stale: [] });
}
