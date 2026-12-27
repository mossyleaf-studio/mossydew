const OWNER = 'mossydew.owner';
const KEPT = ['mossydew.sound', 'mossydew.projectsFolded'];

export function forgetAccount(storage) {
    Array.from({ length: storage.length }, (_, index) => storage.key(index))
        .filter((key) => key.startsWith('mossydew.') && !KEPT.includes(key))
        .forEach((key) => storage.removeItem(key));
}

export function claimStorage(storage, owner) {
    const previous = storage.getItem(OWNER);
    if (previous !== null && previous !== owner) forgetAccount(storage);
    storage.setItem(OWNER, owner);
}

export const isOwner = (storage, owner) => storage.getItem(OWNER) === owner;
