import type { Rarity } from '../herbarium/catalog.ts';

export type Pot = { number: number; yield: number; plantedAt: string | null } & ({ species: string; rarity: Rarity } | { species: null; rarity: null });
