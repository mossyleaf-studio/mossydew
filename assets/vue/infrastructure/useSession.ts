import type { Settings } from '../domain/settings/settings.ts';

interface Session {
    id: string;
    email: string;
    displayName: string;
    settings: Settings;
    logoutToken: string;
    accountsUrl: string;
}

let session: Session | null | undefined;

export function useSession() {
    if (session === undefined) {
        const element = document.getElementById('app-session');
        session = element ? JSON.parse(String(element.textContent)) : null;
    }
    return session;
}
