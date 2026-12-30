import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useFriends } from './useFriends.ts';
import { failedLoads } from './useLoad.ts';
import { useToast } from './useToast.ts';

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const goal = { id: 'g1', title: 'Moss', target: 20, total: 0, departed: 0, endsOn: '2030-01-01', reachedAt: null, active: true, members: [] };

let scope = effectScope();

async function leaveAnswered(status: number) {
    let loads = 0;
    const fetch = vi.fn(async (_: string, init: { method: string }) => {
        if (init.method === 'POST') return answer(status, {});
        loads += 1;
        return loads === 1 ? answer(200, { friends: [], goals: [goal] }) : answer(500, {});
    });
    vi.stubGlobal('fetch', fetch);
    scope = effectScope();
    const friends = scope.run(() => useFriends())!;
    await vi.waitFor(() => expect(friends.page.value).not.toBeNull());
    fetch.mockClear();
    loads = 1;

    await friends.leave(goal);

    return {
        sent: fetch.mock.calls.map(([url, init]) => `${init.method} ${url}`),
        toasts: useToast().toasts.map((toast) => toast.type),
    };
}

describe('useFriends', () => {
    afterEach(() => {
        scope.stop();
        vi.unstubAllGlobals();
        useToast().toasts.splice(0);
    });

    it.each([
        [200, ['success'], []],
        [404, ['error'], ['GET /api/friends']],
        [500, ['error'], []],
    ])('after a %i on leaving a goal, toasts %j and reloads %j', async (status, toasts, reloads) => {
        expect(await leaveAnswered(status)).toEqual({ sent: ['POST /api/goals/g1/leave', ...reloads], toasts });
        expect(failedLoads()).toEqual([]);
    });
});
