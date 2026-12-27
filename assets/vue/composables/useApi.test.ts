import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../i18n/index.ts', () => ({ t: (key: string) => key }));

const TODAY = '/api/tasks/today';
const PLAYER = '/api/player';
const COMPLETE = 'POST /api/tasks/a/complete';
const PLAN = 'POST /api/tasks/b/plan';

describe('useApi hold', () => {
    let api: ReturnType<typeof import('./useApi.ts').useApi>;
    let answers: Record<string, { body: unknown; refreshed?: boolean }>;
    let today: { value: unknown };
    let player: { value: unknown };

    function answer(key: string, body: unknown, refreshed: Record<string, unknown> | null = null) {
        answers[key] = refreshed === null ? { body } : { body: { data: body, refreshed }, refreshed: true };
    }

    beforeEach(async () => {
        vi.resetModules();
        answers = {};
        vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
            const { body, refreshed = false } = answers[`${init.method} ${url}`]!;
            return { status: 200, ok: true, headers: new Headers(refreshed ? { 'X-Refreshed': '1' } : {}), json: async () => body };
        }));
        const { useApi } = await import('./useApi.ts');
        vi.stubGlobal('document', { getElementById: () => null });
        api = useApi();
        today = { value: null };
        player = { value: null };
        answer(`GET ${TODAY}`, 'v1');
        answer(`GET ${PLAYER}`, 'p1');
        await api.load(TODAY, today);
        await api.load(PLAYER, player);
    });

    it('holds refreshed task views but not the player while a completion is held', async () => {
        answer(COMPLETE, { id: 'a' }, { [TODAY]: 'v2', [PLAYER]: 'p2' });
        const release = api.hold();

        await api.post('/api/tasks/a/complete', {}, { held: true });

        expect(today.value).toBe('v1');
        expect(player.value).toBe('p2');
        expect(api.holding.value).toBe(true);
        release();
        expect(today.value).toBe('v2');
        expect(api.holding.value).toBe(false);
    });

    it('defers background refreshes and pushes the latest payload at release', async () => {
        const release = api.hold();
        answer(`GET ${TODAY}`, 'v3');

        await api.refreshAll();

        expect(today.value).toBe('v1');
        release();
        expect(today.value).toBe('v3');
    });

    it('waits for the last release', async () => {
        answer(COMPLETE, { id: 'a' }, { [TODAY]: 'v2' });
        const first = api.hold();
        const second = api.hold();
        await api.post('/api/tasks/a/complete', {}, { held: true });

        first();
        expect(today.value).toBe('v1');
        second();
        expect(today.value).toBe('v2');
    });

    it('a write other than the held completion publishes at once and drops the held payloads', async () => {
        answer(COMPLETE, { id: 'a' }, { [TODAY]: 'v2' });
        answer(PLAN, { id: 'b' }, { [TODAY]: 'v4' });
        const release = api.hold();
        await api.post('/api/tasks/a/complete', {}, { held: true });

        await api.post('/api/tasks/b/plan', { when: 'today' });

        expect(today.value).toBe('v4');
        expect(api.holding.value).toBe(false);
        release();
        expect(today.value).toBe('v4');
    });

    it('a URL first loaded during the hold publishes normally', async () => {
        const other = { value: null };
        answer('GET /api/tasks/c', 'c1');
        answer(COMPLETE, { id: 'a' }, { '/api/tasks/c': 'c2' });
        api.hold();

        await api.load('/api/tasks/c', other);
        expect(other.value).toBe('c1');
        await api.post('/api/tasks/a/complete', {}, { held: true });

        expect(other.value).toBe('c2');
    });

    it('settle releases every hold', async () => {
        answer(COMPLETE, { id: 'a' }, { [TODAY]: 'v2' });
        api.hold();
        api.hold();
        await api.post('/api/tasks/a/complete', {}, { held: true });

        api.settle();

        expect(today.value).toBe('v2');
        expect(api.holding.value).toBe(false);
    });

    it('refetches a read that a write overtook so a page opened meanwhile is never left empty', async () => {
        const inbox = { value: null };
        const base = globalThis.fetch;
        let release: () => void;
        let reads = 0;
        vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
            if (url !== '/api/tasks/inbox') return base(url, init);
            reads += 1;
            if (reads === 1) await new Promise<void>((resolve) => { release = resolve; });
            return { status: 200, ok: true, headers: new Headers(), json: async () => `inbox${reads}` };
        }));
        answer(PLAN, { id: 'b' });

        const loading = api.load('/api/tasks/inbox', inbox);
        await api.post('/api/tasks/b/plan');
        release!();
        await loading;

        expect(inbox.value).toBe('inbox2');
        expect(reads).toBe(2);
    });
});

describe('useApi pending deletes', () => {
    let useApi: typeof import('./useApi.ts').useApi;
    let pendingDeletes: Set<string>;

    beforeEach(async () => {
        vi.resetModules();
        vi.stubGlobal('fetch', vi.fn(async () => ({
            status: 200,
            ok: true,
            headers: new Headers(),
            json: async () => [{ id: 'a', parentId: null }, { id: 's', parentId: 'a' }, { id: 'b', parentId: null }],
        })));
        ({ useApi } = await import('./useApi.ts'));
        ({ pendingDeletes } = await import('../tasks/pendingDeletes.ts'));
        vi.stubGlobal('document', { getElementById: () => null });
    });

    it('a followed list loses a pending task and gets it back without a new request', async () => {
        const inbox: { value: { id: string }[] | null } = { value: null };
        await useApi().load('/api/tasks/inbox', inbox);

        pendingDeletes.add('a');
        expect(inbox.value!.map((task) => task.id)).toEqual(['b']);

        pendingDeletes.delete('a');
        expect(inbox.value!.map((task) => task.id)).toEqual(['a', 's', 'b']);
        expect(fetch).toHaveBeenCalledTimes(1);
    });
});

describe('useApi with no answer from the server', () => {
    let api: ReturnType<typeof import('./useApi.ts').useApi>;
    const server = vi.fn<() => Promise<object>>();

    beforeEach(async () => {
        vi.resetModules();
        vi.stubGlobal('fetch', server.mockReset().mockImplementation(async () => { throw new TypeError('Failed to fetch'); }));
        vi.stubGlobal('document', { getElementById: () => null });
        api = (await import('./useApi.ts')).useApi();
    });

    it.each(['post', 'put', 'patch', 'del', 'get'] as const)('%s raises the unreachable message', async (method) => {
        await expect(api[method]('/api/tasks')).rejects.toMatchObject({ message: 'common.unreachable', status: 0, violations: [] });
        expect(api.pending.value).toBe(0);
    });

    it('a first load raises it and the next one asks the server again', async () => {
        const inbox = { value: null };
        await expect(api.load('/api/tasks/inbox', inbox)).rejects.toThrow('common.unreachable');

        server.mockImplementation(async () => ({ status: 200, ok: true, headers: new Headers(), json: async () => 'inbox' }));
        await api.load('/api/tasks/inbox', inbox);

        expect(inbox.value).toBe('inbox');
    });

    it('a proxy error without JSON keeps the generic message', async () => {
        server.mockImplementation(async () => ({ status: 502, ok: false, headers: new Headers(), json: async () => { throw new SyntaxError(); } }));

        await expect(api.get('/api/tasks')).rejects.toMatchObject({ message: 'common.error', status: 502 });
    });
});
