import { onBeforeUnmount, onMounted } from 'vue';

const CONTROLS = ':is(a[href], button, [tabindex="0"]):not([tabindex="-1"], :disabled)';
const POP_INS = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], .toast';
const PRESSES = ['pointerdown', 'pointerup', 'pointercancel'];
const KEYS = ['keydown', 'keyup'] as const;

interface Level {
    node: Element;
    block: Element;
    siblings: Element[];
    index: number;
    position: number;
}

interface Held {
    element: HTMLElement;
    popIn: HTMLElement | null;
    levels: Level[];
    opener: Held | null;
}

const controlsIn = (node: Element) => [...(node.matches(CONTROLS) ? [node as HTMLElement] : []), ...node.querySelectorAll<HTMLElement>(CONTROLS)].filter((control) => control.checkVisibility());
const lostFocus = () => document.activeElement === null || document.activeElement === document.body;

function openerOf(popIn: HTMLElement | null, previous: Held | null): Held | null {
    if (popIn === null) return null;
    for (let held = previous; held; held = held.opener) {
        if (held.popIn === popIn) return held.opener;
    }
    return previous;
}

function hold(element: HTMLElement, previous: Held | null): Held {
    const popIn = element.closest<HTMLElement>(POP_INS);
    const levels: Level[] = [];
    for (let node: HTMLElement = element; node.parentElement && node !== popIn && node.id !== 'main'; node = node.parentElement) {
        const siblings = [...node.parentElement.children];
        levels.push({ node, block: node.parentElement, siblings, index: siblings.indexOf(node), position: controlsIn(node).indexOf(element) });
    }
    return { element, popIn, levels, opener: openerOf(popIn, previous) };
}

function replacementIn({ block, siblings, index, position }: Level) {
    const next = block.children[index] ?? block.lastElementChild;
    if (!next) return undefined;
    const controls = controlsIn(next);
    return (siblings.includes(next) ? controls[position] : undefined) ?? controls[0];
}

function targetOf(held: Held | null): HTMLElement | null {
    if (!held) return document.getElementById('main');
    if (held.element.isConnected) return held.element;
    if (held.popIn && !held.popIn.isConnected) return targetOf(held.opener);
    const removed = held.levels.findIndex(({ node, block }) => !node.isConnected && block.isConnected);
    const around = held.levels.slice(removed).filter(({ block }) => block.id !== 'main');
    return around.map(replacementIn).find(Boolean) ?? held.popIn ?? document.getElementById('main');
}

export const focusPlaced = () => Boolean(document.activeElement?.closest('#main *, [role="dialog"]'));

export function useKeptFocus() {
    let held: Held | null = null;
    let pressing = false;
    let tabbing = false;
    let tabbedAway = false;

    const follow = ({ target }: FocusEvent) => {
        tabbing = tabbedAway = false;
        held = hold(target as HTMLElement, held);
    };
    const tab = ({ type, key }: KeyboardEvent) => { if (key === 'Tab') tabbing = type === 'keydown'; };
    const leave = () => { tabbedAway = tabbing; };
    const letGo = () => { if (lostFocus()) held = null; };
    const press = ({ type }: Event) => { pressing = type === 'pointerdown'; };
    const giveBack = () => { if (held && !pressing && !tabbedAway && lostFocus()) targetOf(held)?.focus({ preventScroll: true }); };
    const observer = new MutationObserver(() => setTimeout(giveBack));

    onMounted(() => {
        document.addEventListener('focusin', follow);
        document.addEventListener('focusout', leave);
        KEYS.forEach((type) => document.addEventListener(type, tab, true));
        PRESSES.forEach((type) => document.addEventListener(type, press, true));
        document.addEventListener('click', letGo, true);
        observer.observe(document.body, { childList: true, subtree: true });
    });

    onBeforeUnmount(() => {
        document.removeEventListener('focusin', follow);
        document.removeEventListener('focusout', leave);
        KEYS.forEach((type) => document.removeEventListener(type, tab, true));
        PRESSES.forEach((type) => document.removeEventListener(type, press, true));
        document.removeEventListener('click', letGo, true);
        observer.disconnect();
    });
}
