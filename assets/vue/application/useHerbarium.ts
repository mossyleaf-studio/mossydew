import { ref } from 'vue';
import { loadHerbarium } from '../infrastructure/api/gamification.ts';
import { useLoad } from './useLoad.ts';
import type { Herbarium } from '../domain/herbarium/herbarium.ts';

export function useHerbarium() {
    const herbarium = ref<Herbarium | null>(null);
    useLoad(loadHerbarium, herbarium);

    return { herbarium };
}
