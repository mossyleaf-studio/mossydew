import { ref } from 'vue';
import { withStorage } from '../device/storage.js';
import { isStale, parse, resumable, start } from '../focus/timer.js';
import { useSound } from './useSound.js';

const KEY = 'mossydew.focus';

function read() {
    return withStorage((storage) => {
        const now = Date.now();
        const stored = parse(storage.getItem(KEY), now);
        return stored && !isStale(stored, now) ? stored : null;
    });
}

const timer = ref(read());

function save(value) {
    timer.value = value;
    withStorage((storage) => {
        if (value) storage.setItem(KEY, JSON.stringify(value));
        else storage.removeItem(KEY);
    });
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
