export type FacilityId = 'glasshouse' | 'misters' | 'rain_barrel';

export interface Facility {
    id: FacilityId;
    level: number;
    maxLevel: number;
    effect: number;
    nextEffect: number | null;
    cost: number | null;
}
