const FIRST_LETTER = 65;
const TINT_LEVELS = 3;

export const SEATS = ['armchair', 'sofa', 'bed'];

export const blocksCell = (piece: string | null) => piece !== null && !SEATS.includes(piece);

export const columnLetter = (column: number) => String.fromCharCode(FIRST_LETTER + column);

export const cellName = (cell: number, size: number) => `${columnLetter(cell % size)}${Math.floor(cell / size) + 1}`;

export function wallsOf(rooms: readonly number[], size: number, cell: number) {
    return {
        right: cell % size < size - 1 && rooms[cell + 1] !== rooms[cell],
        bottom: cell + size < rooms.length && rooms[cell + size] !== rooms[cell],
    };
}

export function roomTints(rooms: readonly number[], size: number) {
    const touching = Array.from({ length: Math.max(...rooms) + 1 }, () => new Set<number>());
    const touch = (first: number, second: number) => {
        touching[first]?.add(second);
        touching[second]?.add(first);
    };
    rooms.forEach((room, cell) => {
        const { right, bottom } = wallsOf(rooms, size, cell);
        const east = rooms[cell + 1];
        const south = rooms[cell + size];
        if (right && east !== undefined) touch(room, east);
        if (bottom && south !== undefined) touch(room, south);
    });

    const tints: number[] = [];
    touching.forEach((neighbours, room) => {
        const used = [...neighbours].filter((neighbour) => neighbour < room).map((neighbour) => tints[neighbour]);
        const counts = Array.from({ length: TINT_LEVELS }, (_, tint) => used.filter((candidate) => candidate === tint).length);
        tints[room] = counts.indexOf(Math.min(...counts));
    });

    return tints;
}
