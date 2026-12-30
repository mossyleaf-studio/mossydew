import { afterEach, beforeEach, expect, test, vi, type Mock } from 'vitest';
import { useKeptFocus } from './useKeptFocus.ts';

vi.mock('vue', () => ({ onMounted: (mounted: () => void) => mounted(), onBeforeUnmount: () => {} }));

interface FakeElement {
    id: string | undefined;
    parentElement: FakeElement | null;
    children: FakeElement[];
    isConnected: boolean;
    focus: Mock;
    matches: () => boolean;
    closest: () => null;
    checkVisibility: () => boolean;
    querySelectorAll: () => FakeElement[];
    readonly lastElementChild: FakeElement | null;
}

const element = (parentElement: FakeElement | null, id?: string) => {
    const node: FakeElement = {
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

type Listener = (event: { target: FakeElement; type?: string; key?: string }) => void;

let listeners: Record<string, Listener>;
let mutated: () => void;
let body: FakeElement;
let main: FakeElement;

beforeEach(() => {
    vi.useFakeTimers();
    listeners = {};
    body = element(null, 'body');
    main = element(body, 'main');
    vi.stubGlobal('document', { body, activeElement: body, getElementById: () => main, addEventListener: (type: string, listener: Listener) => { listeners[type] = listener; } });
    vi.stubGlobal('MutationObserver', class {
        constructor(callback: () => void) { mutated = callback; }

        observe() {}
    });
    useKeptFocus();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

function focus(target: FakeElement) {
    Object.assign(document, { activeElement: target });
    listeners['focusin']!({ target });
}

test('a tooltip that closes while focus is moving on does not pull it back', () => {
    const [sun, plan] = [element(main), element(main)];
    focus(sun);

    Object.assign(document, { activeElement: body });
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
    Object.assign(document, { activeElement: body });
    mutated();
    vi.runAllTimers();

    expect(second.focus).toHaveBeenCalledWith({ preventScroll: true });
});

test('a tooltip that closes after Tab has left the page does not pull focus back', () => {
    const more = element(main);
    focus(more);

    listeners['keydown']?.({ target: more, type: 'keydown', key: 'Tab' });
    listeners['focusout']?.({ target: more });
    Object.assign(document, { activeElement: body });
    listeners['keyup']?.({ target: body, type: 'keyup', key: 'Tab' });
    mutated();
    vi.runAllTimers();

    expect(more.focus).not.toHaveBeenCalled();
});

test('a focused element removed after a Tab that stayed on the page still hands focus back', () => {
    const list = element(main);
    const [first, second] = [element(list), element(list)];
    listeners['keydown']?.({ target: body, type: 'keydown', key: 'Tab' });
    listeners['focusout']?.({ target: body });
    focus(first);

    list.children.splice(0, 1);
    first.isConnected = false;
    Object.assign(document, { activeElement: body });
    listeners['focusout']?.({ target: first });
    mutated();
    vi.runAllTimers();

    expect(second.focus).toHaveBeenCalledWith({ preventScroll: true });
});
