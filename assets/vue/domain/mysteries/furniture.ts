import { Armchair, Bath, Bed, CookingPot, LampFloor, LibraryBig, Piano, PlantPot, Sofa, Toilet, Tv, WashingMachine } from '../../presentation/icons.ts';
import { SEATS } from './board.ts';

export const FURNITURE = {
    armchair: Armchair,
    sofa: Sofa,
    bed: Bed,
    plant: PlantPot,
    books: LibraryBig,
    bath: Bath,
    toilet: Toilet,
    tv: Tv,
    piano: Piano,
    lamp: LampFloor,
    stove: CookingPot,
    washer: WashingMachine,
};

export type Furniture = keyof typeof FURNITURE;

export const BLOCKERS = (Object.keys(FURNITURE) as Furniture[]).filter((piece) => !SEATS.includes(piece));
