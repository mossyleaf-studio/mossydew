import type { Rarity } from '../herbarium/catalog.ts';
import type { Species } from '../herbarium/species.ts';
import type { Quadrant } from '../tasks/task.ts';
import type { Facility } from './facility.ts';
import type { Pot } from './pot.ts';

export interface Greenhouse {
    dew: number;
    dewGathered: number;
    yieldTenths: number;
    wateringMultiplier: number;
    pots: Pot[];
    maxPots: number;
    facilities: Facility[];
    expedition: { cost: number; trips: number; speciesLeft: number };
    plantable: { species: string; rarity: Rarity; yield: number; pot: number | null }[];
    taskDew: { quadrant: Quadrant | null; base: number; watering: number; mist: number; amount: number }[];
}

export type Expedition = { species: Species; nextCost: number };
