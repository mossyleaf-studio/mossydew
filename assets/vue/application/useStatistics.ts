import { ref } from 'vue';
import { loadStatistics } from '../infrastructure/api/gamification.ts';
import { useLoad } from './useLoad.ts';
import type { Statistics } from '../domain/stats/statistics.ts';

export function useStatistics() {
    const statistics = ref<Statistics | null>(null);
    useLoad(loadStatistics, statistics);

    return { statistics };
}
