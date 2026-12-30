import { ref, watch } from 'vue';
import { withStorage } from '../infrastructure/device/storage.ts';

const KEY = 'mossydew.projectsFolded';

const stored = () => withStorage((storage) => storage.getItem(KEY) === 'on', false);

export const projectsFolded = ref(stored());

watch(projectsFolded, (value) => {
    withStorage((storage) => storage.setItem(KEY, value ? 'on' : 'off'));
});
