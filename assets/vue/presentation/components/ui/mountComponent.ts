import { TooltipProvider } from 'reka-ui';
import { createApp, h, nextTick, reactive, type App, type Component } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, vi } from 'vitest';
import { useToast } from '../../../application/useToast.ts';
import { i18n } from '../../../i18n/index.ts';

const apps: App[] = [];
const blank = { render: () => null };

afterEach(async () => {
    const { toasts, dismiss } = useToast();
    [...toasts].forEach((toast) => dismiss(toast.id));
    apps.splice(0).forEach((app) => app.unmount());
    await nextTick();
    document.body.removeAttribute('style');
    document.body.innerHTML = '';
});

export async function mount(component: Component, props: Record<string, unknown> = {}, { slots = {}, path = '/' }: { slots?: Record<string, () => unknown>; path?: string } = {}) {
    const state = reactive<Record<string, unknown> & { open?: unknown }>({ ...props });
    if ('open' in state) state['onUpdate:open'] = (value: unknown) => { state.open = value; };
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [{ path: '/', name: 'home', component: blank }, { path: '/focus', name: 'focus', component: blank }, { path: '/friends', name: 'friends', component: blank }],
    });
    await router.push(path);
    const app = createApp({
        render: () => h(TooltipProvider, { delayDuration: 400, ignoreNonKeyboardFocus: true }, { default: () => h(component, { ...state }, slots) }),
    });
    app.use(i18n).use(router).mount(document.body.appendChild(document.createElement('div')));
    apps.push(app);
    await new Promise((resolve) => setTimeout(resolve, 5));

    return state;
}

export const nameOf = (element: Element): string | undefined => element.getAttribute('aria-label')
    ?? document.getElementById(element.getAttribute('aria-labelledby') ?? '')?.textContent?.trim()
    ?? element.textContent?.trim();

export const find = <E extends HTMLElement = HTMLElement>(selector: string, name?: string) => [...document.querySelectorAll<E>(selector)].find((element) => !name || nameOf(element) === name) ?? null;

export const button = (name: string) => find('button', name);

export const until = (check: () => void) => vi.waitFor(check, { interval: 5 });

export function press(key: string) {
    if (!document.activeElement) throw new Error('No element to press a key on');
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}
