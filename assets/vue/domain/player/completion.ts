import type { Species } from '../herbarium/species.ts';
import type { Task } from '../tasks/task.ts';
import type { Player } from './player.ts';

export interface Completion {
    task: Task;
    reward: { xp: number } | null;
    dew: { base: number; watering: number; mist: number; amount: number } | null;
    leveledUpTo: number | null;
    newSpecies: Species[];
    player: Player;
    parent: Task | null;
    goalsReached: string[];
    cluesRevealed: number;
}
