import type { Rarity } from './catalog.ts';

export interface Herbarium {
    total: number;
    specimens: { number: number; species: string; rarity: Rarity; collectedAt: string }[];
    remaining: Record<Rarity, number>;
}
