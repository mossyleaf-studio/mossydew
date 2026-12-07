const TASK_VIEWS = {
    name: 'nav.taskViews',
    tabs: [
        { to: '/matrix', label: 'nav.matrix' },
        { to: '/upcoming', label: 'nav.upcoming' },
        { to: '/all', label: 'nav.all' },
        { to: '/done', label: 'nav.done' },
    ],
};

const GARDEN = [
    { to: '/herbarium', label: 'nav.herbarium' },
    { to: '/greenhouse', label: 'nav.greenhouse' },
    { to: '/mysteries', label: 'nav.mysteries' },
    { to: '/achievements', label: 'nav.achievements' },
    { to: '/stats', label: 'nav.stats' },
];

const ENTRIES = new Map([['inbox', '/inbox'], ['friends', '/friends'], ['settings', '/settings'], ['credits', '/settings']]);

export function sectionOf(path, mysteries = false) {
    if (TASK_VIEWS.tabs.some((tab) => tab.to === path)) return TASK_VIEWS;
    if (!GARDEN.some((tab) => tab.to === path)) return null;
    return { name: 'nav.garden', tabs: mysteries ? GARDEN : GARDEN.filter((tab) => tab.to !== '/mysteries') };
}

export function entryOf(path) {
    if (path === '/') return '/';
    return sectionOf(path, true)?.tabs[0].to ?? ENTRIES.get(path.split('/')[1]) ?? null;
}
