import type { Quadrant } from '../tasks/task.ts';

const TENTHS = 10;
const PERCENT = 100;
const HALF = 2;

export function yieldBreakdown(pots: readonly { species: string | null; yield: number }[], mistersPercent: number) {
    const terms = pots.filter((pot) => pot.species).map((pot) => pot.yield);

    return {
        terms,
        sum: terms.reduce((total, term) => total + term, 0),
        factor: (PERCENT + mistersPercent) / PERCENT,
    };
}

export function bonusBreakdown(quadrant: Quadrant | null, yieldTenths: number, wateringMultiplier: number) {
    const shares: Partial<Record<Quadrant, { multiplier: number; divisor: number }>> = {
        schedule: { multiplier: wateringMultiplier, divisor: TENTHS },
        do_first: { multiplier: wateringMultiplier, divisor: HALF * TENTHS },
        delegate: { multiplier: 1, divisor: TENTHS },
    };
    const share = quadrant ? shares[quadrant] : undefined;
    if (!share) return null;

    const numerator = yieldTenths * share.multiplier;

    return {
        yield: yieldTenths / TENTHS,
        multiplier: share.multiplier,
        halved: share.divisor === HALF * TENTHS,
        exact: numerator / share.divisor,
        rounded: numerator % share.divisor !== 0,
    };
}
