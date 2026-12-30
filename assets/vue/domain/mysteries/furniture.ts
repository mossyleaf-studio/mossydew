import { SEATS } from './board.ts';

const PIECES = ['armchair', 'sofa', 'bed', 'plant', 'books', 'bath', 'toilet', 'tv', 'piano', 'lamp', 'stove', 'washer'] as const;

export type Furniture = (typeof PIECES)[number];

export const BLOCKERS = PIECES.filter((piece) => !SEATS.includes(piece));
