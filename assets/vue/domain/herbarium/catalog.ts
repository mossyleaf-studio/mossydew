import SPECIES from '../../herbarium/species.json';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'very_rare';

interface Species {
    scientificName: string;
    taxon: string;
    photo: string;
    attribution: string;
    license: string;
    source: string;
}

const KNOWN: Record<string, Species | undefined> = SPECIES;
const LICENSES: Record<string, string> = { cc0: 'CC0', 'cc-by': 'CC BY' };

export function speciesOf(slug: string) {
    const species = KNOWN[slug];
    return species ? { slug, ...species, licenseLabel: LICENSES[species.license] ?? species.license } : null;
}

export function allSpecies() {
    return Object.keys(SPECIES).flatMap((slug) => speciesOf(slug) ?? []);
}
