import { useSession } from '../composables/useSession.js';
import { claimStorage, isOwner } from './accountStorage.js';

const owner = useSession()?.id;

function claim() {
    try {
        claimStorage(window.localStorage, owner);
        window.addEventListener('pageshow', (event) => {
            if (!event.persisted || isOwner(window.localStorage, owner)) return;
            document.documentElement.hidden = true;
            window.location.reload();
        });
    } catch {
        return;
    }
}

if (owner) claim();
