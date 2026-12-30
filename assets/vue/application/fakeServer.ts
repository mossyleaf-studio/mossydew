import { vi } from 'vitest';

export function fakeServer() {
    const pending: { key: string; body: unknown; answer: (status: number, data?: unknown) => void; refresh: (url: string, data: unknown) => void }[] = [];
    vi.stubGlobal('fetch', (url: string, { method, body }: RequestInit) => new Promise<Response>((resolve, reject) => {
        pending.push({
            key: `${method} ${url}`,
            body: body ? JSON.parse(String(body)) : undefined,
            answer: (status, data) => (status ? resolve(new Response(status === 204 ? null : JSON.stringify(data ?? null), { status })) : reject(new TypeError('offline'))),
            refresh: (refreshed, data) => resolve(new Response(JSON.stringify({ data: null, refreshed: { [refreshed]: data } }), { headers: { 'X-Refreshed': '1' } })),
        });
    }));

    return {
        waiting: () => pending.length,
        next: (key: string) => vi.waitFor(() => {
            const index = pending.findIndex((call) => call.key === key);
            const [call] = index === -1 ? [] : pending.splice(index, 1);
            if (!call) throw new Error(`No ${key} among: ${pending.map((other) => other.key).join()}`);
            return call;
        }),
    };
}
