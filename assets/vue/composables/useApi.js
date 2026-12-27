import { getCurrentScope, onScopeDispose, ref, watch } from 'vue';
import { t } from '../i18n/index.js';
import { pendingDeletes, withoutPending } from '../tasks/pendingDeletes.ts';

export class ApiError extends Error {
    constructor(message, status, violations = []) {
        super(message);
        this.status = status;
        this.violations = violations;
    }

    get fieldErrors() {
        return Object.fromEntries(this.violations.map((v) => [v.propertyPath, v.title ?? v.message]));
    }
}

const REFRESH_HEADER = 'X-Refresh';
const REFRESHED_HEADER = 'X-Refreshed';

const cache = new Map();
const targets = new Map();
const fetching = new Map();
const pending = ref(0);
const PLAYER_URL = '/api/player';
const heldUrls = new Set();
const deferredUrls = new Set();
const holders = new Set();
const holding = ref(false);
let generation = 0;
let preloaded = null;

function takePreloaded(url) {
    if (preloaded === null) {
        const element = document.getElementById('app-preload');
        preloaded = new Map(element ? Object.entries(JSON.parse(element.textContent)) : []);
        element?.remove();
    }
    if (!preloaded.has(url)) return { found: false };
    const data = preloaded.get(url);
    preloaded.delete(url);
    return { found: true, data };
}

function publish(url, data) {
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

function unfollow(url, target) {
    targets.get(url)?.delete(target);
    if (targets.get(url)?.size === 0) targets.delete(url);
}

function follow(url, target) {
    [...targets.keys()].filter((followed) => followed !== url).forEach((followed) => unfollow(followed, target));
    if (!targets.has(url)) targets.set(url, new Set());
    if (targets.get(url).has(target)) return;
    targets.get(url).add(target);
    if (getCurrentScope()) {
        onScopeDispose(() => unfollow(url, target));
    }
}

async function send(method, url, body, refresh = []) {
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
            body: json ? JSON.stringify(body) : undefined,
        }).catch(() => {
            throw new ApiError(t('common.unreachable'), 0);
        });

        if (response.status === 401) {
            window.location.assign('/login');
        }

        const payload = response.status === 204 ? null : await response.json().catch(() => null);

        if (!response.ok) {
            throw new ApiError(payload?.detail ?? payload?.title ?? t('common.error'), response.status, payload?.violations ?? []);
        }

        if (method === 'GET') return payload;

        return response.headers.has(REFRESHED_HEADER) ? payload : { data: payload, refreshed: {} };
    } finally {
        pending.value -= 1;
    }
}

function fresh(url) {
    if (!fetching.has(url)) {
        const startedAt = generation;
        const request = send('GET', url)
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
    return fetching.get(url);
}

async function reload(url) {
    await fetching.get(url)?.catch(() => {});
    return fresh(url);
}

async function load(url, target, staleFailed = () => {}) {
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

async function change(method, url, body, { held = false } = {}) {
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
        get: (url) => send('GET', url),
        post: (url, body = {}, options = {}) => change('POST', url, body, options),
        put: (url, body = {}) => change('PUT', url, body),
        patch: (url, body = {}) => change('PATCH', url, body),
        del: (url) => change('DELETE', url),
    };
}
