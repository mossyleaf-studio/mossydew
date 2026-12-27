import { useSession } from '../composables/useSession.js';
import { claimStorage, isOwner } from './accountStorage.js';
import { withStorage } from './storage.js';

const owner = useSession()?.id;

function claim() {
    withStorage((storage) => {
        claimStorage(storage, owner);
        window.addEventListener('pageshow', (event) => {
            if (!event.persisted || isOwner(storage, owner)) return;
            document.documentElement.hidden = true;
            window.location.reload();
        });
    });
}

if (owner) claim();
