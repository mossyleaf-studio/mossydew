import { useSession } from '../infrastructure/useSession.ts';
import { forgetAccount } from '../infrastructure/device/accountStorage.ts';
import { withStorage } from '../infrastructure/device/storage.ts';

export function useAccount() {
    return {
        session: useSession(),
        signOut: () => {
            withStorage(forgetAccount);
        },
    };
}
