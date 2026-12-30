import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { useRoute } from 'vue-router';
import { button, find, mount, until } from '../components/ui/mountComponent.ts';
import { useToast } from '../../application/useToast.ts';
import JoinFriendPage from './JoinFriendPage.vue';

const Page = defineComponent(() => {
    const route = useRoute();

    return () => [h(JoinFriendPage, { token: 'a'.repeat(48) }), h('output', route.path)];
});

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const toasts = () => useToast().toasts.map(({ type, message }) => [type, message]);

async function accept(...answers: (Response | Error)[]) {
    const fetch = vi.fn().mockResolvedValueOnce(answer(200, { inviter: 'Fern', expiresAt: '2030-01-01' }));
    answers.forEach((next) => (next instanceof Error ? fetch.mockRejectedValueOnce(next) : fetch.mockResolvedValueOnce(next)));
    vi.stubGlobal('fetch', fetch);
    await mount(Page);
    await until(() => expect(button('Accept')).not.toBeNull());
    const shownAt = Date.now();
    await until(() => expect(Date.now()).toBeGreaterThan(shownAt));
    button('Accept')!.focus();
    button('Accept')!.click();
}

describe('JoinFriendPage', () => {
    it.each([
        ['a server error', answer(500, { detail: 'Boom' }), 'Boom'],
        ['an unreachable server', new TypeError('offline'), expect.any(String)],
    ])('keeps the invitation and a focused button after %s, then accepts on retry', async (_, failure, message) => {
        await accept(failure, answer(200, { displayName: 'Fern' }));

        await until(() => expect(toasts()).toEqual([['error', message]]));
        await until(() => expect(button('Accept')!.getAttribute('aria-busy')).toBeNull());
        expect(document.body.textContent).toContain('Fern');
        expect(document.activeElement).toBe(button('Accept'));

        button('Accept')!.click();

        await until(() => expect(find('output')!.textContent).toBe('/friends'));
        expect(toasts().at(-1)![0]).toBe('success');
    });

    it('replaces the invitation with the reason of a refusal', async () => {
        await accept(answer(409, { detail: 'Already friends' }));

        await until(() => expect(document.body.textContent).toContain('Already friends'));
        expect(button('Accept')).toBeNull();
        expect(find('a', 'Back to friends')).not.toBeNull();
        expect(toasts()).toEqual([]);
    });
});
