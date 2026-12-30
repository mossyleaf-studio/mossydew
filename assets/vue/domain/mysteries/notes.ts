export interface Notes {
    placements: (number | null)[];
    crosses: number[];
}

export const emptyNotes = (size: number): Notes => ({ placements: Array<number | null>(size).fill(null), crosses: [] });

export const copyNotes = (notes: Notes): Notes => ({ placements: [...notes.placements], crosses: [...notes.crosses] });

export function occupantOf(placements: Notes['placements'], cell: number) {
    const person = placements.indexOf(cell);

    return person === -1 ? null : person;
}

export function place(notes: Notes, person: number, cell: number): Notes {
    return {
        placements: notes.placements.map((current, index) => {
            if (index === person) return cell;
            return current === cell ? null : current;
        }),
        crosses: notes.crosses.filter((crossed) => crossed !== cell),
    };
}

export function remove(notes: Notes, person: number): Notes {
    return {
        placements: notes.placements.map((current, index) => (index === person ? null : current)),
        crosses: notes.crosses,
    };
}

export function toggleCross(notes: Notes, cell: number): Notes {
    const crosses = notes.crosses.includes(cell)
        ? notes.crosses.filter((crossed) => crossed !== cell)
        : [...notes.crosses, cell].sort((first, second) => first - second);

    return { placements: notes.placements, crosses };
}

export const clearCrosses = (notes: Notes): Notes => ({ placements: notes.placements, crosses: [] });

export function tap(notes: Notes, cell: number, person: number | null) {
    if (person !== null) return place(notes, person, cell);
    const occupant = occupantOf(notes.placements, cell);

    return occupant === null ? toggleCross(notes, cell) : remove(notes, occupant);
}

export const everyonePlaced = (notes: Notes) => notes.placements.every((cell) => cell !== null);
