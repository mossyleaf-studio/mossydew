import { pickedOn } from '../domain/tasks/nextUp.ts';
import { withStorage } from '../infrastructure/device/storage.ts';

const KEY = 'mossydew.nextUp';

export function readPick(date: string) {
    return withStorage((storage) => pickedOn(storage.getItem(KEY), date));
}

export function savePick(date: string, id: string | null) {
    withStorage((storage) => {
        if (id) storage.setItem(KEY, JSON.stringify({ date, id }));
        else storage.removeItem(KEY);
    });
}
