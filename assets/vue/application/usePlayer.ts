import { computed, ref } from 'vue';
import { useApi } from '../infrastructure/useApi.ts';
import { sharedLoad } from './useLoad.ts';

export interface Player {
    displayName: string;
    xp: number;
    level: number;
    levelStartXp: number;
    nextLevelXp: number;
    streak: number;
    bestStreak: number;
    speciesCollected: number;
    speciesTotal: number;
    dew: number;
    newAchievements: string[];
}

const player = ref<Player | null>(null);
const shared = sharedLoad('/api/player', player);

export function usePlayer() {
    const api = useApi();

    const progress = computed(() => {
        if (!player.value) return 0;
        const { xp, levelStartXp, nextLevelXp } = player.value;
        return Math.min(1, Math.max(0, (xp - levelStartXp) / (nextLevelXp - levelStartXp)));
    });

    return {
        player,
        progress,
        load: () => shared.retry(),
        markAchievementsSeen: () => api.post('/api/achievements/seen'),
    };
}
