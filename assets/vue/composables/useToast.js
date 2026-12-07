import { reactive } from 'vue';

const state = reactive({ toasts: [] });
let nextId = 1;

const DURATION = { success: 3500, error: 7000, info: 4000 };
const ACTION_DURATION = 8000;

function push(type, message, action = null) {
    const id = nextId++;
    state.toasts.push({ id, type, message, duration: action ? ACTION_DURATION : DURATION[type], action });
    return id;
}

function dismiss(id) {
    const index = state.toasts.findIndex((toast) => toast.id === id);
    if (index !== -1) {
        const [toast] = state.toasts.splice(index, 1);
        queueMicrotask(() => {
            if (!toast.acted) toast.action?.expire?.();
        });
    }
}

function update(id, message) {
    const toast = state.toasts.find((item) => item.id === id);
    if (toast) toast.message = message;
}

function act(toast) {
    toast.acted = true;
    toast.action.run();
}

async function attempt(action, successMessage = null) {
    try {
        await action();
        if (successMessage) push('success', successMessage);
        return true;
    } catch (error) {
        push('error', error.message);
        return false;
    }
}

export function useToast() {
    return {
        toasts: state.toasts,
        success: (message, action = null) => push('success', message, action),
        error: (message) => push('error', message),
        info: (message) => push('info', message),
        attempt,
        dismiss,
        update,
        act,
    };
}
