import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useKeptFocus } from './useKeptFocus.js';

vi.mock('vue', () => ({ onMounted: (mounted) => mounted(), onBeforeUnmount: () => {} }));

const element = (parentElement, id) => {
    const node = {
        id, parentElement, children: [], isConnected: true, focus: vi.fn(),
        matches: () => id !== 'main',
        closest: () => null,
        checkVisibility: () => true,
        querySelectorAll: () => node.children,
        get lastElementChild() { return node.children.at(-1) ?? null; },
    };
    parentElement?.children.push(node);
    return node;
};

let listeners;
let mutated;
let body;
let main;

beforeEach(() => {
    vi.useFakeTimers();
    listeners = {};
    body = element(null, 'body');
    main = element(body, 'main');
    vi.stubGlobal('document', { body, activeElement: body, getElementById: () => main, addEventListener: (type, listener) => { listeners[type] = listener; } });
    vi.stubGlobal('MutationObserver', class {
        constructor(callback) { mutated = callback; }

        observe() {}
    });
    useKeptFocus();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

function focus(target) {
    document.activeElement = target;
    listeners.focusin({ target });
}

test('a tooltip that closes while focus is moving on does not pull it back', () => {
    const [sun, plan] = [element(main), element(main)];
    focus(sun);

    document.activeElement = body;
    mutated();
    focus(plan);
    vi.runAllTimers();

    expect(sun.focus).not.toHaveBeenCalled();
});

test('a focused element that disappears hands focus to the one that takes its place', () => {
    const list = element(main);
    const [first, second] = [element(list), element(list)];
    focus(first);

    list.children.splice(0, 1);
    first.isConnected = false;
    document.activeElement = body;
    mutated();
    vi.runAllTimers();

    expect(second.focus).toHaveBeenCalledWith({ preventScroll: true });
});
