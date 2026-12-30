import { ref, watch } from 'vue';
import { withStorage } from '../infrastructure/device/storage.ts';

const KEY = 'mossydew.dropZones';

const stored = () => withStorage((storage) => storage.getItem(KEY) !== 'off', true);

export const dropZones = ref(stored());

watch(dropZones, (value) => {
    withStorage((storage) => storage.setItem(KEY, value ? 'on' : 'off'));
});
