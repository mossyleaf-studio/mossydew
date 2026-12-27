import { ref, watch } from 'vue';

const KEY = 'mossydew.dropZones';

function stored() {
    try {
        return window.localStorage.getItem(KEY) !== 'off';
    } catch {
        return true;
    }
}

export const dropZones = ref(stored());

watch(dropZones, (value) => {
    try {
        window.localStorage.setItem(KEY, value ? 'on' : 'off');
    } catch {
        return;
    }
});
