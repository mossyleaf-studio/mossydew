import { pickedOn } from '../tasks/nextUp.js';
import { withStorage } from '../device/storage.js';

const KEY = 'mossydew.nextUp';

export function readPick(date) {
    return withStorage((storage) => pickedOn(storage.getItem(KEY), date));
}

export function savePick(date, id) {
    withStorage((storage) => {
        if (id) storage.setItem(KEY, JSON.stringify({ date, id }));
        else storage.removeItem(KEY);
    });
}
