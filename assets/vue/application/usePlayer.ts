import { computed, ref } from 'vue';
import { loadPlayer, markAchievementsSeen } from '../infrastructure/api/gamification.ts';
import { sharedLoad } from './useLoad.ts';
import type { Player } from '../domain/player/player.ts';

const player = ref<Player | null>(null);
const shared = sharedLoad(loadPlayer, player);

export function usePlayer() {
    const progress = computed(() => {
        if (!player.value) return 0;
        const { xp, levelStartXp, nextLevelXp } = player.value;
        return Math.min(1, Math.max(0, (xp - levelStartXp) / (nextLevelXp - levelStartXp)));
    });

    return {
        player,
        progress,
        load: () => shared.retry(),
        markAchievementsSeen,
    };
}
