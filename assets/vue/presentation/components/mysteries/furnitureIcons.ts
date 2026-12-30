import { Armchair, Bath, Bed, CookingPot, LampFloor, LibraryBig, Piano, PlantPot, Sofa, Toilet, Tv, WashingMachine } from '../../icons.ts';
import type { Furniture } from '../../../domain/mysteries/furniture.ts';

export const FURNITURE_ICONS: Record<Furniture, typeof Armchair> = {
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
