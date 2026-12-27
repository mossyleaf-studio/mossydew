import { computed, ref } from 'vue';
import { useApi } from './useApi.ts';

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
        load: () => api.load('/api/player', player),
        markAchievementsSeen: () => api.post('/api/achievements/seen'),
    };
}
