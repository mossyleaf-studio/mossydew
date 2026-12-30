import { ref, watch } from 'vue';
import { withStorage } from '../infrastructure/device/storage.ts';

declare global {
    interface Window {
        webkitAudioContext?: typeof AudioContext;
    }
}

const KEY = 'mossydew.sound';

const stored = () => withStorage((storage) => storage.getItem(KEY) === 'on', false);

const enabled = ref(stored());
let context: AudioContext | null = null;

watch(enabled, (value) => {
    withStorage((storage) => storage.setItem(KEY, value ? 'on' : 'off'));
});

function plip(context: AudioContext, at: number, pitch: number) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(pitch, at);
    oscillator.frequency.exponentialRampToValueAtTime(pitch * 2.4, at + 0.08);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.35, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.2);
}

function audio() {
    context ??= new (window.AudioContext ?? window.webkitAudioContext)();
    return context;
}

function play(notes: [number, number][]) {
    if (!enabled.value) return;
    const context = audio();
    const now = context.currentTime;
    notes.forEach(([delay, pitch]) => plip(context, now + delay, pitch));
}

export function useSound() {
    return {
        enabled,
        prime: () => { if (enabled.value) audio().resume(); },
        drip: () => play([[0.4, 520], [0.54, 780]]),
        levelUp: () => play([[0.15, 392], [0.27, 523], [0.39, 659], [0.51, 784], [1.05, 1046], [1.13, 1318], [1.21, 1568]]),
    };
}
