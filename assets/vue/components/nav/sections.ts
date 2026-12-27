interface Tab {
    to: string;
    label: string;
}

interface Section {
    name: string;
    tabs: Tab[];
}

const TASK_VIEWS: Section = {
    name: 'nav.taskViews',
    tabs: [
        { to: '/matrix', label: 'nav.matrix' },
        { to: '/upcoming', label: 'nav.upcoming' },
        { to: '/all', label: 'nav.all' },
        { to: '/done', label: 'nav.done' },
    ],
};

const GARDEN: Tab[] = [
    { to: '/greenhouse', label: 'nav.greenhouse' },
    { to: '/herbarium', label: 'nav.herbarium' },
    { to: '/mysteries', label: 'nav.mysteries' },
];

const PROGRESS: Section = {
    name: 'nav.progress',
    tabs: [
        { to: '/stats', label: 'nav.stats' },
        { to: '/achievements', label: 'nav.achievements' },
    ],
};

const ENTRIES = new Map([['inbox', '/inbox'], ['friends', '/friends'], ['settings', '/settings'], ['credits', '/settings']]);

export function sectionOf(path: string, mysteries = false): Section | null {
    if (TASK_VIEWS.tabs.some((tab) => tab.to === path)) return TASK_VIEWS;
    if (PROGRESS.tabs.some((tab) => tab.to === path)) return PROGRESS;
    if (!GARDEN.some((tab) => tab.to === path)) return null;
    return { name: 'nav.garden', tabs: mysteries ? GARDEN : GARDEN.filter((tab) => tab.to !== '/mysteries') };
}

export function entryOf(path: string): string | null {
    if (path === '/') return '/';
    return sectionOf(path, true)?.tabs[0]!.to ?? ENTRIES.get(path.split('/')[1] ?? '') ?? null;
}
