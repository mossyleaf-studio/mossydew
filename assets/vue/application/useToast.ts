import { reactive } from 'vue';
import { describeError } from './describeError.ts';

type Kind = 'success' | 'error' | 'info';

interface Action {
    label: string;
    run: () => unknown;
    expire?: () => void;
}

interface Toast {
    id: number;
    type: Kind;
    message: string;
    duration: number;
    action: Action | null;
    acted?: boolean;
}

const state = reactive<{ toasts: Toast[] }>({ toasts: [] });
let nextId = 1;

const DURATION = { success: 3500, error: 7000, info: 4000 };
const ACTION_DURATION = 8000;

function push(type: Kind, message: string, action: Action | null = null) {
    const id = nextId++;
    state.toasts.push({ id, type, message, duration: action ? ACTION_DURATION : DURATION[type], action });
    return id;
}

function dismiss(id: number) {
    const index = state.toasts.findIndex((toast) => toast.id === id);
    if (index !== -1) {
        const [toast] = state.toasts.splice(index, 1);
        queueMicrotask(() => {
            if (toast && !toast.acted) toast.action?.expire?.();
        });
    }
}

function update(id: number, message: string) {
    const toast = state.toasts.find((item) => item.id === id);
    if (toast) toast.message = message;
}

function act(toast: Toast) {
    toast.acted = true;
    toast.action?.run();
}

async function attempt(action: () => unknown, successMessage: string | null = null) {
    try {
        await action();
        if (successMessage) push('success', successMessage);
        return true;
    } catch (error) {
        push('error', describeError(error));
        return false;
    }
}

export function useToast() {
    return {
        toasts: state.toasts,
        success: (message: string, action: Action | null = null) => push('success', message, action),
        error: (message: string) => push('error', message),
        info: (message: string) => push('info', message),
        attempt,
        dismiss,
        update,
        act,
    };
}
