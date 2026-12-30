import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useFriendInvite } from './useFriendInvite.ts';
import { failedLoads } from './useLoad.ts';
import { useToast } from './useToast.ts';

const TOKEN = 'a'.repeat(48);
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const invitation = () => answer(200, { inviter: 'Fern', expiresAt: '2030-01-01' });

let scope = effectScope();

function open(token: string, ...answers: (Response | Error)[]) {
    const fetch = vi.fn();
    answers.forEach((next) => (next instanceof Error ? fetch.mockRejectedValueOnce(next) : fetch.mockResolvedValueOnce(next)));
    vi.stubGlobal('fetch', fetch);
    scope = effectScope();
    return { fetch, invite: scope.run(() => useFriendInvite(token))! };
}

describe('useFriendInvite', () => {
    afterEach(() => {
        scope.stop();
        vi.unstubAllGlobals();
        useToast().toasts.splice(0);
    });

    it.each([TOKEN.slice(1), `${TOKEN}a`, TOKEN.toUpperCase(), 'z'.repeat(48)])('sends nothing for %s, which is not an invite', (token) => {
        const { fetch, invite } = open(token);

        expect(invite.problem.value).not.toBeNull();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('keeps the reason of a refusal', async () => {
        const { invite } = open(TOKEN, answer(410, { detail: 'Used' }));

        await vi.waitFor(() => expect(invite.problem.value).toBe('Used'));
        expect(failedLoads()).toEqual([]);
    });

    it.each([
        ['a server error', answer(500, { detail: 'Boom' })],
        ['no answer', new TypeError('offline')],
    ])('says the load failed after %s, then loads on retry', async (_, failure) => {
        const { invite } = open(TOKEN, failure, invitation());

        await vi.waitFor(() => expect(failedLoads()).toHaveLength(1));
        expect(invite.problem.value).toBeNull();

        await failedLoads()[0]!.retry();

        expect(invite.invitation.value?.inviter).toBe('Fern');
        expect(failedLoads()).toEqual([]);
    });

    it('accepts without naming the invite in X-Refresh', async () => {
        const { fetch, invite } = open(TOKEN, invitation(), answer(200, { displayName: 'Fern' }));
        await vi.waitFor(() => expect(invite.invitation.value).not.toBeNull());

        expect(await invite.accept()).toBe(true);

        expect(fetch.mock.calls[1]![0]).toBe(`/api/friends/invites/${TOKEN}/accept`);
        expect(JSON.stringify(fetch.mock.calls[1]![1].headers)).not.toContain(TOKEN);
        expect(JSON.stringify(useToast().toasts)).not.toContain(TOKEN);
    });
});
