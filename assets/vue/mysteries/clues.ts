import type { CountTranslate } from '../i18n/index.ts';
import { columnLetter } from './board.ts';

type ClueKind =
    | 'in_room'
    | 'on_furniture'
    | 'beside_furniture'
    | 'in_row'
    | 'in_column'
    | 'same_room'
    | 'north_of'
    | 'west_of'
    | 'empty_room'
    | 'room_holds'
    | 'alone_with_murderer'
    | 'north_by'
    | 'west_by'
    | 'furniture_north'
    | 'furniture_south'
    | 'furniture_east'
    | 'furniture_west'
    | 'alone'
    | 'alone_with'
    | 'grid_corner'
    | 'room_corner'
    | 'only_on'
    | 'room_has'
    | 'not_beside'
    | 'someone_on'
    | 'someone_beside'
    | 'same_diagonal'
    | 'room_at_least'
    | 'north_of_furniture'
    | 'south_of_furniture'
    | 'east_of_furniture'
    | 'west_of_furniture'
    | 'seat_count'
    | 'every_room_occupied'
    | 'room_cap'
    | 'gender_seated'
    | 'pairing';

interface Fact {
    kind: ClueKind;
    person?: number;
    other?: number;
    room?: number;
    furniture?: string;
    number?: number;
    gender?: string;
    bound?: string;
    companion?: true;
}

export interface Clue extends Fact {
    then?: Fact;
}

interface Plan {
    people: readonly string[];
    genders: readonly string[];
    kinds: readonly string[];
}

type Resolver = (clue: Fact, plan: Plan) => string | number | undefined;

interface Sentence {
    params?: Record<string, Resolver>;
    phrases?: Record<string, (clue: Fact, plan: Plan) => string>;
    plural?: (clue: Fact) => number | undefined;
    variant?: (clue: Fact, gender: string | undefined) => string | undefined;
}

interface Message {
    key: string;
    params: Record<string, string | number | undefined>;
    phrases: Record<string, string>;
    plural: number | undefined;
}

const person = (clue: Fact, plan: Plan) => plan.people[clue.person ?? -1];
const other = (clue: Fact, plan: Plan) => plan.people[clue.other ?? -1];
const row = (clue: Fact) => clue.number! + 1;
const column = (clue: Fact) => columnLetter(clue.number!);
const roomPhrase = (clue: Fact, plan: Plan) => `mysteries.rooms.${plan.kinds[clue.room ?? -1]}.in`;
const furniturePhrase = (variant: string) => (clue: Fact) => `mysteries.furniture.${clue.furniture}.${variant}`;
const count = (clue: Fact) => clue.number;
const than = (clue: Fact, plan: Plan) => `mysteries.than.${/^[aeiouàâäéèêëîïôöûü]/i.test(String(other(clue, plan))) ? 'vowel' : 'consonant'}`;
const someone = (clue: Fact) => `mysteries.someone.${clue.gender}`;
const subjectGender = (clue: Fact, gender: string | undefined) => gender;
const ownGender = (clue: Fact) => clue.gender;

const MESSAGES: Record<ClueKind, Sentence> = {
    in_room: { params: { person }, phrases: { room: roomPhrase } },
    on_furniture: { params: { person }, phrases: { furniture: furniturePhrase('on') } },
    beside_furniture: { params: { person }, phrases: { furniture: furniturePhrase('beside') } },
    in_row: { params: { person, row } },
    in_column: { params: { person, column } },
    same_room: { params: { person, other } },
    north_of: { params: { person, other }, phrases: { than } },
    west_of: { params: { person, other }, phrases: { than } },
    empty_room: { phrases: { room: roomPhrase } },
    room_holds: { phrases: { room: roomPhrase }, plural: count },
    alone_with_murderer: { params: { person } },
    north_by: { params: { person, other }, phrases: { than }, plural: count },
    west_by: { params: { person, other }, phrases: { than }, plural: count },
    furniture_north: { params: { person }, phrases: { furniture: furniturePhrase('a') }, plural: count },
    furniture_south: { params: { person }, phrases: { furniture: furniturePhrase('a') }, plural: count },
    furniture_east: { params: { person }, phrases: { furniture: furniturePhrase('a') }, plural: count },
    furniture_west: { params: { person }, phrases: { furniture: furniturePhrase('a') }, plural: count },
    alone: { params: { person }, variant: subjectGender },
    alone_with: { params: { person }, phrases: { someone }, variant: subjectGender },
    grid_corner: { params: { person } },
    room_corner: { params: { person } },
    only_on: { params: { person }, phrases: { furniture: furniturePhrase('on') } },
    room_has: { params: { person }, phrases: { furniture: furniturePhrase('a') } },
    not_beside: { params: { person }, phrases: { furniture: furniturePhrase('none') } },
    someone_on: { params: { person }, phrases: { someone, furniture: furniturePhrase('on') } },
    someone_beside: { params: { person }, phrases: { furniture: furniturePhrase('beside') } },
    same_diagonal: { params: { person, other } },
    room_at_least: { phrases: { room: roomPhrase }, plural: count },
    north_of_furniture: { params: { person }, phrases: { furniture: furniturePhrase('than') } },
    south_of_furniture: { params: { person }, phrases: { furniture: furniturePhrase('than') } },
    east_of_furniture: { params: { person }, phrases: { furniture: furniturePhrase('than') } },
    west_of_furniture: { params: { person }, phrases: { furniture: furniturePhrase('than') } },
    seat_count: { phrases: { furniture: furniturePhrase('on') }, plural: count, variant: (clue) => clue.bound },
    every_room_occupied: {},
    room_cap: { plural: count },
    gender_seated: { phrases: { furniture: furniturePhrase('on') }, plural: count, variant: ownGender },
    pairing: { variant: ownGender },
};

const resolve = <T>(resolvers: Record<string, (clue: Fact, plan: Plan) => T> = {}, clue: Fact, plan: Plan): Record<string, T> => Object.fromEntries(Object.entries(resolvers).map(([name, resolver]) => [name, resolver(clue, plan)]));

function clueMessage(fact: Fact, plan: Plan, gender: string | undefined, pronoun: boolean | undefined): Message {
    const { params, phrases, plural, variant } = MESSAGES[fact.kind];
    const named = resolve(params, fact, plan);
    const phrased = resolve(phrases, fact, plan);
    if (pronoun && 'person' in named) {
        delete named['person'];
        phrased['person'] = `mysteries.pronoun.${gender}`;
    }

    return {
        key: variant ? `mysteries.sentence.${fact.kind}.${variant(fact, gender)}` : `mysteries.sentence.${fact.kind}`,
        params: named,
        phrases: phrased,
        plural: plural?.(fact),
    };
}

export function clueMessages(clue: Clue, plan: Plan): [Message, ...Message[]] {
    const gender = plan.genders[clue.person ?? -1];
    const first = clueMessage(clue, plan, gender, false);

    const pronoun = clue.then?.companion || plan.genders[clue.other ?? -1] !== gender;

    return clue.then ? [first, clueMessage(clue.then, plan, clue.then.companion ? clue.gender : gender, pronoun)] : [first];
}

function sentence({ key, params, phrases, plural }: Message, t: CountTranslate) {
    const named = { ...params, ...Object.fromEntries(Object.entries(phrases).map(([name, phrase]) => [name, t(phrase, params)])) };

    return plural === undefined ? t(key, named) : t(key, named, plural);
}

export function clueText(clue: Clue, plan: Plan, t: CountTranslate) {
    return clueMessages(clue, plan).map((message) => sentence(message, t)).join(' ');
}
