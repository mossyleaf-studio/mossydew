import { computed, ref } from 'vue';

export function useChanged(values: () => unknown) {
    const copy = ref<string | null>(null);
    return {
        changed: computed(() => copy.value !== null && JSON.stringify(values()) !== copy.value),
        take: () => { copy.value = JSON.stringify(values()); },
    };
}
