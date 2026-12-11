import { test } from '@playwright/test';
import { signIn } from './support/session.js';
import { expectCleanLayout } from './support/layout.js';

const PAGES = ['/', '/upcoming', '/all', '/inbox', '/matrix', '/done', '/projects', '/herbarium', '/greenhouse', '/mysteries', '/achievements', '/friends', '/stats', '/settings', '/credits'];

for (const path of PAGES) {
    test(`nothing is cut off on ${path}`, async ({ page }) => {
        await signIn(page);
        await expectCleanLayout(page, path);
    });
}
