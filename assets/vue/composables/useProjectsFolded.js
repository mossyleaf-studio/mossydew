import { ref, watch } from 'vue';

const KEY = 'mossydew.projectsFolded';

function stored() {
    try {
        return window.localStorage.getItem(KEY) === 'on';
    } catch {
        return false;
    }
}

export const projectsFolded = ref(stored());

watch(projectsFolded, (value) => {
    try {
        window.localStorage.setItem(KEY, value ? 'on' : 'off');
    } catch {
        projectsFolded.value = value;
    }
});
