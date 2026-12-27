import { getCurrentScope, onScopeDispose, ref, watch } from 'vue';
import { t } from '../i18n/index.js';
import { pendingDeletes, withoutPending } from '../tasks/pendingDeletes.ts';
import { ApiError, type Changed, type Problem, type Target, type Write } from './apiShapes.ts';

export { ApiError };

const REFRESH_HEADER = 'X-Refresh';
const REFRESHED_HEADER = 'X-Refreshed';

const cache = new Map<string, unknown>();
const targets = new Map<string, Set<Target<unknown>>>();
const fetching = new Map<string, Promise<unknown>>();
const pending = ref(0);
const PLAYER_URL = '/api/player';
const heldUrls = new Set<string>();
const deferredUrls = new Set<string>();
const holders = new Set<object>();
const holding = ref(false);
let generation = 0;
let preloaded: Map<string, unknown> | null = null;

function takePreloaded(url: string) {
    if (preloaded === null) {
        const element = document.getElementById('app-preload');
        preloaded = new Map(element ? Object.entries(JSON.parse(element.textContent!)) : []);
        element?.remove();
    }
    if (!preloaded.has(url)) return { found: false };
    const data = preloaded.get(url);
    preloaded.delete(url);
    return { found: true, data };
}

function publish(url: string, data: unknown) {
    cache.set(url, data);
    if (heldUrls.has(url)) deferredUrls.add(url);
    else targets.get(url)?.forEach((target) => { target.value = withoutPending(data); });
}

function settle() {
    holders.clear();
    heldUrls.clear();
    holding.value = false;
    deferredUrls.forEach((url) => publish(url, cache.get(url)));
    deferredUrls.clear();
}

function hold() {
    const holder = {};
    holders.add(holder);
    holding.value = true;
    [...targets.keys()].filter((url) => url !== PLAYER_URL).forEach((url) => heldUrls.add(url));
    return () => {
        if (holders.delete(holder) && holders.size === 0) settle();
    };
}

watch(pendingDeletes, () => {
    [...targets.keys()].filter((url) => cache.has(url)).forEach((url) => publish(url, cache.get(url)));
}, { flush: 'sync' });

function unfollow(url: string, target: Target<unknown>) {
    targets.get(url)?.delete(target);
    if (targets.get(url)?.size === 0) targets.delete(url);
}

function follow(url: string, target: Target<unknown>) {
    [...targets.keys()].filter((followed) => followed !== url).forEach((followed) => unfollow(followed, target));
    if (!targets.has(url)) targets.set(url, new Set());
    if (targets.get(url)!.has(target)) return;
    targets.get(url)!.add(target);
    if (getCurrentScope()) {
        onScopeDispose(() => unfollow(url, target));
    }
}

function send<T = unknown>(method: 'GET', url: string): Promise<T>;
function send(method: Write, url: string, body: unknown, refresh: string[]): Promise<Changed>;
async function send(method: 'GET' | Write, url: string, body?: unknown, refresh: string[] = []): Promise<unknown> {
    const json = body !== undefined;
    pending.value += 1;
    try {
        const response = await fetch(url, {
            method,
            credentials: 'same-origin',
            headers: {
                Accept: 'application/json',
                ...(json ? { 'Content-Type': 'application/json' } : {}),
                ...(refresh.length > 0 ? { [REFRESH_HEADER]: JSON.stringify(refresh) } : {}),
            },
            ...(json ? { body: JSON.stringify(body) } : {}),
        }).catch(() => {
            throw new ApiError(t('common.unreachable'), 0);
        });

        if (response.status === 401) {
            window.location.assign('/login');
        }

        const payload = response.status === 204 ? null : await response.json().catch(() => null);

        if (!response.ok) {
            const problem: Problem | null = payload;
            throw new ApiError(problem?.detail ?? problem?.title ?? t('common.error'), response.status, problem?.violations ?? []);
        }

        if (method === 'GET') return payload;

        return response.headers.has(REFRESHED_HEADER) ? payload : { data: payload, refreshed: {} };
    } finally {
        pending.value -= 1;
    }
}

function fresh(url: string): Promise<unknown> {
    if (!fetching.has(url)) {
        const startedAt = generation;
        const request: Promise<unknown> = send('GET', url)
            .then((data) => {
                if (startedAt !== generation) {
                    fetching.delete(url);
                    return fresh(url);
                }
                publish(url, data);
                return cache.get(url) ?? data;
            })
            .finally(() => {
                if (fetching.get(url) === request) fetching.delete(url);
            });
        fetching.set(url, request);
    }
    return fetching.get(url)!;
}

function reload<T = unknown>(url: string): Promise<T>;
async function reload(url: string): Promise<unknown> {
    await fetching.get(url)?.catch(() => {});
    return fresh(url);
}

function load<T>(url: string, target: Target<T>, staleFailed?: (error: unknown) => void): Promise<T>;
async function load(url: string, target: Target<unknown>, staleFailed: (error: unknown) => void = () => {}): Promise<unknown> {
    follow(url, target);
    const preload = takePreloaded(url);
    if (preload.found) {
        publish(url, preload.data);
        return preload.data;
    }
    if (cache.has(url)) {
        target.value = withoutPending(cache.get(url));
        fresh(url).catch(staleFailed);
        return target.value;
    }
    return fresh(url);
}

function change<T = unknown>(method: Write, url: string, body?: unknown, options?: { held?: boolean }): Promise<T>;
async function change(method: Write, url: string, body?: unknown, { held = false } = {}): Promise<unknown> {
    const { data, refreshed = {} } = await send(method, url, body, [...targets.keys()]);
    generation += 1;
    if (!held) settle();
    Object.entries(refreshed).forEach(([refreshedUrl, value]) => publish(refreshedUrl, value));
    return data;
}

async function refreshAll() {
    await Promise.allSettled([...targets.keys()].map((url) => fresh(url)));
}

export function useApi() {
    return {
        load,
        reload,
        refreshAll,
        hold,
        settle,
        holding,
        pending,
        get: <T = unknown>(url: string) => send<T>('GET', url),
        post: <T = unknown>(url: string, body: unknown = {}, options: { held?: boolean } = {}) => change<T>('POST', url, body, options),
        put: <T = unknown>(url: string, body: unknown = {}) => change<T>('PUT', url, body),
        patch: <T = unknown>(url: string, body: unknown = {}) => change<T>('PATCH', url, body),
        del: <T = unknown>(url: string) => change<T>('DELETE', url),
    };
}
