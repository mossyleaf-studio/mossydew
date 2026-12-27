import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: './tests',
    timeout: 60000,
    fullyParallel: true,
    workers:Number(process.env.E2E_LANES ?? 1),
    reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
    use: {
        baseURL: `${process.env.BASE_URL ?? 'http://php-e2e'}:${8001 + Number(process.env.TEST_PARALLEL_INDEX ?? 0)}`,
        testIdAttribute: 'data-test',
        locale: 'en-GB',
        timezoneId: 'Europe/Paris',
        trace: process.env.CI ? 'retain-on-failure' : 'off',
    },
    projects: [
        { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /mobile\.spec\.js/ },
        { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec\.js/ },
        { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: false }, testMatch: /adhd-fresh-start\.spec\.js/ },
    ],
});
