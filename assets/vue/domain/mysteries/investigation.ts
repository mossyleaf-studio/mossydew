import type { Clue, Plan } from './clues.ts';
import type { Furniture } from './furniture.ts';
import type { Notes } from './notes.ts';

export interface Investigation extends Plan {
    size: number;
    rooms: readonly number[];
    furniture: readonly (Furniture | null)[];
    victim: number;
    rules: readonly Clue[];
}

export type CaseView = Investigation & { id: string; clues: Clue[]; hiddenClues: number; notes: Notes } & (
    { solved: true; solution: number[]; murderer: number } | { solved: false; solution: null; murderer: null }
);

export interface Mystery {
    investigation: CaseView | null;
    solved: number;
}

export const suspectsOf = ({ people, victim }: Pick<Investigation, 'people' | 'victim'>) => people
    .map((name, person) => ({ person, name }))
    .filter(({ person }) => person !== victim);

export function sceneKind({ solution, victim, rooms, kinds }: Pick<Investigation, 'victim' | 'rooms' | 'kinds'> & { solution: readonly number[] }) {
    const cell = solution[victim];
    const room = cell === undefined ? undefined : rooms[cell];

    return room === undefined ? undefined : kinds[room];
}
