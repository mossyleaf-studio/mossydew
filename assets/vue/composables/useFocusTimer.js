import { ref } from 'vue';
import { isStale, parse, resumable, start } from '../focus/timer.js';
import { useSound } from './useSound.js';

const KEY = 'mossydew.focus';

function read() {
    try {
        const now = Date.now();
        const stored = parse(window.localStorage.getItem(KEY), now);
        return stored && !isStale(stored, now) ? stored : null;
    } catch {
        return null;
    }
}

const timer = ref(read());

function save(value) {
    timer.value = value;
    try {
        if (value) window.localStorage.setItem(KEY, JSON.stringify(value));
        else window.localStorage.removeItem(KEY);
    } catch {
        return;
    }
}

export function useFocusTimer() {
    const sound = useSound();

    return {
        timer,
        restore: () => save(read()),
        start(taskId, minutes) {
            sound.prime();
            save(start(taskId, minutes, Date.now()));
        },
        clear(taskId) {
            if (timer.value?.taskId === taskId) save(null);
        },
        resume(snapshot) {
            if (resumable(snapshot, timer.value, Date.now())) save(snapshot);
        },
    };
}
