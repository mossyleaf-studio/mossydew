import { computed, ref } from 'vue';

export function useChanged(values) {
    const copy = ref(null);
    return {
        changed: computed(() => copy.value !== null && JSON.stringify(values()) !== copy.value),
        take: () => { copy.value = JSON.stringify(values()); },
    };
}
