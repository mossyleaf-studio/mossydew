import { ref } from 'vue';
import { withStorage } from '../infrastructure/device/storage.ts';

const KEY = 'mossydew.dayBudget';

export function useBudgetNote() {
    const dismissedOn = ref(withStorage((storage) => storage.getItem(KEY)));

    return {
        dismissedOn,
        dismiss(date: string) {
            dismissedOn.value = date;
            withStorage((storage) => storage.setItem(KEY, date));
        },
    };
}
