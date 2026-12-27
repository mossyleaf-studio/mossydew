interface Session {
    id: string;
    email: string;
    displayName: string;
    language: 'en' | 'fr' | null;
    theme: { background: string; accent: string } | null;
    design: string;
    icons: string;
    mysteries: boolean;
    adhdMode: boolean;
    timezone: string;
    logoutToken: string;
    accountsUrl: string;
}

let session: Session | null | undefined;

export function useSession() {
    if (session === undefined) {
        const element = document.getElementById('app-session');
        session = element ? JSON.parse(element.textContent!) : null;
    }
    return session;
}
