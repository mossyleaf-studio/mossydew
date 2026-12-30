import { vi } from 'vitest';

export const settled = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

export function stubServer() {
    const requests: { call: string; answer: (body: unknown, status?: number) => Promise<void>; drop: () => Promise<void> }[] = [];
    vi.stubGlobal('document', { createElement: () => ({}), getElementById: () => null, documentElement: { dataset: {} } });
    vi.stubGlobal('fetch', (url: string, init: { method: string }) => new Promise<Response>((resolve, reject) => {
        requests.push({
            call: `${init.method} ${url}`,
            answer: (body, status = 200) => {
                resolve(new Response(JSON.stringify(body), { status }));
                return settled();
            },
            drop: () => {
                reject(new Error('offline'));
                return settled();
            },
        });
    }));

    return {
        calls: () => requests.map(({ call }) => call),
        last: () => {
            const request = requests.at(-1);
            if (!request) throw new Error('no request');
            return request;
        },
        at: (index: number) => {
            const request = requests[index];
            if (!request) throw new Error(`no request ${index}`);
            return request;
        },
    };
}
