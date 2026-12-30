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
