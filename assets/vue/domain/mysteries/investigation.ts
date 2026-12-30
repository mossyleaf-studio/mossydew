import type { Clue, Plan } from './clues.ts';
import type { Furniture } from './furniture.ts';

export interface Investigation extends Plan {
    size: number;
    rooms: readonly number[];
    furniture: readonly (Furniture | null)[];
    victim: number;
    rules: readonly Clue[];
}
