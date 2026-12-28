import { createRouter, createWebHistory, isNavigationFailure, NavigationFailureType, START_LOCATION } from 'vue-router';
import { adhdMode } from './vue/composables/useAdhdMode.ts';
import { useApi } from './vue/composables/useApi.ts';
import { useToast } from './vue/composables/useToast.ts';
import { t } from './vue/i18n/index.ts';
import { loadPhosphor } from './vue/icons.ts';
import AllTasksPage from './vue/pages/AllTasksPage.vue';
import DonePage from './vue/pages/DonePage.vue';
import InboxPage from './vue/pages/InboxPage.vue';
import InboxSortPage from './vue/pages/InboxSortPage.vue';
import JoinFriendPage from './vue/pages/JoinFriendPage.vue';
import LoadFailedPage from './vue/pages/LoadFailedPage.vue';
import MatrixPage from './vue/pages/MatrixPage.vue';
import NotFoundPage from './vue/pages/NotFoundPage.vue';
import ProjectPage from './vue/pages/ProjectPage.vue';
import ProjectsPage from './vue/pages/ProjectsPage.vue';
import TodayPage from './vue/pages/TodayPage.vue';
import UpcomingPage from './vue/pages/UpcomingPage.vue';

type PageModule = () => Promise<unknown>;

const fetched: PageModule[] = [loadPhosphor];

function onOpening(load: PageModule) {
    let failed = false;
    const attempt = () => load().catch((error: unknown) => {
        failed = true;
        throw error;
    });
    fetched.push(attempt);

    return () => (failed && navigator.onLine ? Promise.reject(new Error('page')) : attempt()).catch((error: unknown) => {
        if (router.currentRoute.value !== START_LOCATION) throw error;
        return LoadFailedPage;
    });
}

const pages = {
    achievements: onOpening(() => import('./vue/pages/AchievementsPage.vue')),
    credits: onOpening(() => import('./vue/pages/CreditsPage.vue')),
    focus: onOpening(() => import('./vue/pages/FocusPage.vue')),
    friends: onOpening(() => import('./vue/pages/FriendsPage.vue')),
    greenhouse: onOpening(() => import('./vue/pages/GreenhousePage.vue')),
    herbarium: onOpening(() => import('./vue/pages/HerbariumPage.vue')),
    mysteries: onOpening(() => import('./vue/pages/MysteriesPage.vue')),
    settings: onOpening(() => import('./vue/pages/SettingsPage.vue')),
    stats: onOpening(() => import('./vue/pages/StatsPage.vue')),
};

export function fetchPagesInAdvance() {
    const whenIdle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 1000));
    whenIdle(() => fetched.forEach((load) => load().catch(() => {})));
}

export const router = createRouter({
    history: createWebHistory(),
    routes: [
        { path: '/', name: 'today', component: TodayPage },
        { path: '/today', redirect: '/' },
        { path: '/upcoming', name: 'upcoming', component: UpcomingPage },
        { path: '/all', name: 'all', component: AllTasksPage },
        { path: '/inbox', name: 'inbox', component: InboxPage },
        { path: '/inbox/sort', name: 'inbox-sort', component: InboxSortPage },
        { path: '/matrix', name: 'matrix', component: MatrixPage },
        { path: '/done', name: 'done', component: DonePage },
        { path: '/projects', name: 'projects', component: ProjectsPage },
        { path: '/projects/:id', name: 'project', component: ProjectPage, props: true },
        { path: '/herbarium', name: 'herbarium', component: pages.herbarium },
        { path: '/greenhouse', name: 'greenhouse', component: pages.greenhouse },
        { path: '/mysteries', name: 'mysteries', component: pages.mysteries },
        { path: '/achievements', name: 'achievements', component: pages.achievements },
        { path: '/friends', name: 'friends', component: pages.friends },
        { path: '/friends/join/:token', name: 'join-friend', component: JoinFriendPage, props: true },
        { path: '/stats', name: 'stats', component: pages.stats },
        { path: '/settings', name: 'settings', component: pages.settings },
        { path: '/credits', name: 'credits', component: pages.credits },
        { path: '/focus/:id([0-9A-HJKMNP-TV-Z]{26})', name: 'focus', component: pages.focus, props: true, beforeEnter: () => (adhdMode.value ? true : { name: 'today' }) },
        { path: '/:path(.*)*', name: 'not-found', component: NotFoundPage },
    ],
    scrollBehavior: () => {
        document.getElementById('main')?.scrollTo(0, 0);
        return { top: 0 };
    },
});

router.afterEach(() => useApi().settle());

let asked = '';
router.beforeEach((to) => {
    asked = to.fullPath;
    if (to.matched[0]?.components?.['default'] === LoadFailedPage) throw new Error('page');
});
router.afterEach((to, from, failure) => {
    if (!isNavigationFailure(failure, NavigationFailureType.cancelled)) asked = to.fullPath;
});

router.onError((error: unknown, to) => {
    if (to.fullPath !== asked) return;
    if (!navigator.onLine) {
        useToast().error(t('common.unreachable'));
        return;
    }
    const open = () => window.location.assign(to.fullPath);
    if (window.location.pathname === to.path) window.addEventListener('popstate', open, { once: true });
    else open();
});
