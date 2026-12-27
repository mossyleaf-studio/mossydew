const OWNER = 'mossydew.owner';
const KEPT = ['mossydew.sound', 'mossydew.projectsFolded'];

type Store = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;

export function forgetAccount(storage: Store) {
    Array.from({ length: storage.length }, (_, index) => storage.key(index))
        .filter((key): key is string => key !== null)
        .filter((key) => key.startsWith('mossydew.') && !KEPT.includes(key))
        .forEach((key) => storage.removeItem(key));
}

export function claimStorage(storage: Store, owner: string) {
    const previous = storage.getItem(OWNER);
    if (previous !== null && previous !== owner) forgetAccount(storage);
    storage.setItem(OWNER, owner);
}

export const isOwner = (storage: Store, owner: string) => storage.getItem(OWNER) === owner;
