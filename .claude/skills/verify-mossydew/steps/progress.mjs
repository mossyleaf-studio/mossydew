export default async ({ expect, main, go, heading, step }) => {
    await step('stats-page', async () => {
        await go('/stats');
        await heading('Statistics');
        for (const label of ['Completed', 'Last 30 days', 'This month', 'This week', 'Open', 'Overdue', 'Streak', 'Best streak', 'Completed per day', 'By quadrant', 'Deadlines met', 'By project']) await expect(main.getByText(label, { exact: true }).locator('visible=true').first()).toBeVisible();
        await expect(main.getByText(/% on time/)).toBeVisible();
    });
    await step('achievements-page', async () => {
        await go('/achievements');
        await expect(main.getByText(/\d+ of \d+ unlocked/)).toBeVisible();
        await expect(main.getByText(/Best streak: \d+ days?/)).toBeVisible();
        await expect(main.getByText(/^Unlocked /).first()).toBeVisible();
    });
};
