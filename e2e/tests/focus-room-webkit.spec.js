import { test } from './support/test.js';
import { freshAccount } from './support/adhd.js';
import { frenchCozyToday, longInbox, walkRowsBothWays, walkRowsWithSelectionBar, walkTodayBothWays } from './support/focus-room.js';

test.use({ browserName: 'webkit' });

test.describe('WebKit phone', () => {
    test.use({ viewport: { width: 390, height: 700 }, hasTouch: true });

    test('Tab keeps every control of Today above the tab bar and the pill', async ({ page }) => {
        test.slow();
        await frenchCozyToday(page);
        await walkTodayBothWays(page);
    });

    test('Tab and Shift+Tab go through a long Inbox without getting stuck or hidden', async ({ page }) => {
        test.slow();
        await freshAccount(page);
        await longInbox(page);
        await walkRowsBothWays(page);
    });

    test('Tab keeps the rows above the selection bar', async ({ page }) => {
        test.slow();
        await freshAccount(page);
        await walkRowsWithSelectionBar(page);
    });
});

test.describe('WebKit desktop', () => {
    test('Tab keeps the rows above the selection bar', async ({ page }) => {
        test.slow();
        await freshAccount(page);
        await walkRowsWithSelectionBar(page);
    });
});
