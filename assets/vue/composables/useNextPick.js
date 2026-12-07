import { pickedOn } from '../tasks/nextUp.js';

const KEY = 'mossydew.nextUp';

export function readPick(date) {
    try {
        return pickedOn(window.localStorage.getItem(KEY), date);
    } catch {
        return null;
    }
}

export function savePick(date, id) {
    try {
        if (id) window.localStorage.setItem(KEY, JSON.stringify({ date, id }));
        else window.localStorage.removeItem(KEY);
    } catch {
        return;
    }
}
