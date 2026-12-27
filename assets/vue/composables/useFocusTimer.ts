import { ref } from 'vue';
import { withStorage } from '../device/storage.ts';
import { isStale, parse, resumable, start } from '../focus/timer.js';
import { useSound } from './useSound.ts';

interface Timer {
    taskId: string;
    minutes: number;
    endsAt: number;
}

const KEY = 'mossydew.focus';

function read(): Timer | null {
    return withStorage((storage) => {
        const now = Date.now();
        const stored: Timer | null = parse(storage.getItem(KEY), now);
        return stored && !isStale(stored, now) ? stored : null;
    });
}

const timer = ref(read());

function save(value: Timer | null) {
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
        start(taskId: string, minutes: number) {
            sound.prime();
            save(start(taskId, minutes, Date.now()));
        },
        clear(taskId: string) {
            if (timer.value?.taskId === taskId) save(null);
        },
        resume(snapshot: Timer | null) {
            if (resumable(snapshot, timer.value, Date.now())) save(snapshot);
        },
    };
}
