import { ref } from 'vue';
import { loadAchievements } from '../infrastructure/api/gamification.ts';
import { useLoad } from './useLoad.ts';
import type { Achievement } from '../domain/player/achievement.ts';

export function useAchievements() {
    const achievements = ref<Achievement[] | null>(null);
    useLoad(loadAchievements, achievements);

    return { achievements };
}
