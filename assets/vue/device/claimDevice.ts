import { useSession } from '../composables/useSession.ts';
import { claimStorage, isOwner } from './accountStorage.ts';
import { withStorage } from './storage.ts';

const owner = useSession()?.id;

function claim(owner: string) {
    withStorage((storage) => {
        claimStorage(storage, owner);
        window.addEventListener('pageshow', (event) => {
            if (!event.persisted || isOwner(storage, owner)) return;
            document.documentElement.hidden = true;
            window.location.reload();
        });
    });
}

if (owner) claim(owner);
