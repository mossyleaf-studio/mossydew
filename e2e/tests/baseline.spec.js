import { expect, returnToStartingState, test } from './support/test.js';
import { authenticate, DEMO, unique } from './support/session.js';

async function demo(page) {
    await authenticate(page, DEMO.account);
    const read = async (path) => (await page.request.get(path)).json();
    return Promise.all(['/api/tasks/inbox', '/api/projects', '/api/player'].map(read));
}

test('the demo account is as the fixtures made it once the database returns to its starting state', async ({ page, playwright, baseURL }) => {
    const before = await demo(page);
    const name = unique('Left behind');
    const project = () => page.request.post('/api/projects', { data: { name, color: 'moss' } });
    expect((await project()).ok()).toBeTruthy();
    expect((await project()).status()).toBe(422);
    expect((await page.request.post('/api/tasks', { data: { title: name } })).ok()).toBeTruthy();
    expect(await demo(page)).not.toEqual(before);

    await returnToStartingState(playwright, baseURL);

    await page.context().clearCookies();
    expect(await demo(page)).toEqual(before);
});
