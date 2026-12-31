<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { RouterLink, RouterView, useRoute } from 'vue-router';
import { Grid2x2, Inbox, Menu, Sprout, Sun } from '../icons.ts';
import { ConfigProvider, TooltipProvider } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import CelebrationLayer from '../components/herbarium/CelebrationLayer.vue';
import PlayerProgress from '../components/herbarium/PlayerProgress.vue';
import NavDrawer from '../components/nav/NavDrawer.vue';
import NavMenu from '../components/nav/NavMenu.vue';
import SectionTabs from '../components/nav/SectionTabs.vue';
import { entryOf } from '../components/nav/sections.ts';
import ProjectEditor from '../components/projects/ProjectEditor.vue';
import BulkBar from '../components/tasks/BulkBar.vue';
import DropZones from '../components/tasks/DropZones.vue';
import ParentSheet from '../components/tasks/ParentSheet.vue';
import StepSheet from '../components/tasks/StepSheet.vue';
import SubtaskMoveDialog from '../components/tasks/SubtaskMoveDialog.vue';
import TaskEditor from '../components/tasks/TaskEditor.vue';
import ToastHost from '../components/ui/ToastHost.vue';
import { dropZones } from '../../application/useDropZones.ts';
import { usePlayer } from '../../application/usePlayer.ts';
import { useKeptFocus } from '../composables/useKeptFocus.ts';
import { useRootTheme } from '../composables/useRootTheme.ts';
import { useTheme } from '../../application/useTheme.ts';
import { useProjects } from '../../application/useProjects.ts';
import { useSelection } from '../../application/useSelection.ts';
import { useSync } from '../../application/useSync.ts';
import { useTabInView } from '../composables/useTabInView.ts';
import { useTaskEditor } from '../../application/useTaskEditor.ts';
import { intlLocale } from '../../i18n/locale.ts';

const { t } = useI18n();
const route = useRoute();
const { load: loadProjects } = useProjects();
const { load: loadPlayer } = usePlayer();
const editor = useTaskEditor();
const creatingProject = ref(false);
const menuOpen = ref(false);
const selection = useSelection();

watch(() => route.path, () => selection.clear());

loadProjects();
loadPlayer();
useSync();
useKeptFocus();
useTabInView();
const { theme, design } = useTheme();
useRootTheme(theme, design);

const TABS = [
    { to: '/', icon: Sun, label: 'nav.today' },
    { to: '/inbox', icon: Inbox, label: 'nav.inbox' },
    { to: '/matrix', icon: Grid2x2, label: 'nav.tasks' },
    { to: '/greenhouse', icon: Sprout, label: 'nav.garden' },
];

const tabActive = (tab: { to: string }) => entryOf(route.path) === tab.to;
const ZONE_ROUTES = ['today', 'inbox', 'project', 'upcoming'];
const zonesShown = computed(() => dropZones.value && typeof route.name === 'string' && ZONE_ROUTES.includes(route.name));
const elsewhere = computed(() => !TABS.some(tabActive));

function focusComposer(event: KeyboardEvent) {
    const typing = event.target instanceof Element && event.target.closest('input, textarea, [contenteditable], [role="dialog"], [role="alertdialog"], [role="menu"]');
    if (!typing && event.key === 'Escape' && selection.selecting.value) {
        selection.clear();
        return;
    }
    if (typing || event.metaKey || event.ctrlKey || event.altKey || event.key !== 'n') return;
    const composer = document.getElementById('task-composer-input');
    if (composer) {
        event.preventDefault();
        composer.focus();
    }
}

onMounted(() => document.addEventListener('keydown', focusComposer));
onBeforeUnmount(() => document.removeEventListener('keydown', focusComposer));

const tabBar = useTemplateRef<HTMLElement>('tabBar');
const main = useTemplateRef<HTMLElement>('main');

function publishTabBarHeight() {
    const height = tabBar.value?.offsetHeight;
    if (height) document.documentElement.style.setProperty('--tab-bar-height', `${height}px`);
    else document.documentElement.style.removeProperty('--tab-bar-height');
}

const tabBarObserver = new ResizeObserver(publishTabBarHeight);
onMounted(() => {
    const content = main.value;
    const bar = tabBar.value;
    if (!content || !bar) return;
    content.style.transition = 'none';
    publishTabBarHeight();
    void content.offsetHeight;
    content.style.transition = '';
    tabBarObserver.observe(bar, { box: 'border-box' });
});
onBeforeUnmount(() => tabBarObserver.disconnect());
</script>

<template>
    <ConfigProvider :locale="intlLocale()">
        <TooltipProvider :delay-duration="400" ignore-non-keyboard-focus>
            <div class="shell" :class="{ 'shell--bare': route.name === 'focus', 'shell--zones': zonesShown }">
                <a class="shell__skip" href="#main">{{ t('nav.skip') }}</a>
                <nav class="shell__rail" :aria-label="t('nav.label')">
                    <NavMenu @new-project="creatingProject = true"><PlayerProgress /></NavMenu>
                </nav>

                <main id="main" ref="main" class="shell__main" tabindex="-1">
                    <div class="shell__strip"><PlayerProgress compact /></div>
                    <SectionTabs />
                    <RouterView />
                </main>

                <div v-if="zonesShown" class="shell__zones"><DropZones /></div>

                <nav ref="tabBar" class="shell__tabs" :aria-label="t('nav.label')">
                    <RouterLink v-for="tab in TABS" :key="tab.to" :to="tab.to" :class="['shell__tab', { 'shell__tab--active': tabActive(tab) }]" active-class="" exact-active-class="">
                        <component :is="tab.icon" size="1.25rem" :stroke-width="1.75" aria-hidden="true" />
                        <span>{{ t(tab.label) }}</span>
                    </RouterLink>
                    <button type="button" :class="['shell__tab', { 'shell__tab--active': elsewhere }]" aria-haspopup="dialog" :aria-expanded="menuOpen" @click="menuOpen = true">
                        <Menu size="1.25rem" :stroke-width="1.75" aria-hidden="true" />
                        <span>{{ t('nav.menu') }}</span>
                    </button>
                </nav>
            </div>

            <NavDrawer v-model:open="menuOpen" @new-project="creatingProject = true" />

            <TaskEditor v-model:open="editor.state.open" :task="editor.state.task" />
            <BulkBar />
            <SubtaskMoveDialog />
            <StepSheet />
            <ParentSheet />
            <ProjectEditor v-model:open="creatingProject" @saved="(project) => project && $router.push(`/projects/${project.id}`)" />
            <CelebrationLayer />
            <ToastHost />
        </TooltipProvider>
    </ConfigProvider>
</template>

<style scoped>
.shell {
    --zones-width: min(30rem, 100vw - 60rem);
    display: grid;
    grid-template-columns: var(--rail-width) minmax(0, 1fr);
    min-height: 100vh;
}

.shell__skip { position: absolute; top: -10rem; left: var(--space-4); z-index: var(--z-skip); padding: var(--space-2) var(--space-4); border-radius: var(--radius); background: var(--color-ink); color: var(--color-surface); font-weight: 600; }
.shell__skip:focus { top: var(--space-4); }

.shell__rail {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: var(--color-border-strong) transparent;
    padding: var(--space-6) var(--space-4) calc(var(--space-6) + env(safe-area-inset-bottom));
    border-right: var(--border-width) solid var(--color-border);
    background: var(--color-sidebar);
}

.shell__main { display: flex; flex-direction: column; gap: var(--space-5); min-width: 0; padding: var(--space-6) var(--space-7) var(--space-7); transition: padding-bottom 160ms ease; }
.shell__main:focus { outline: none; }
.shell__main :deep(.page) { display: flex; flex-direction: column; gap: var(--space-5); width: 100%; max-width: 60rem; }
.shell__main :deep(.page--wide) { max-width: none; }

.shell__strip { display: none; }

.shell__zones { display: none; }

.shell__tabs { display: none; }

@media (min-width: 48.0625rem) {
    .shell { grid-template-rows: minmax(0, 1fr); height: 100dvh; min-height: 0; overflow: hidden; }
    .shell__main { overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--color-border-strong) transparent; padding-bottom: calc(var(--space-7) + env(safe-area-inset-bottom)); }
}

@media (min-width: 80rem) {
    .shell--zones { grid-template-columns: var(--rail-width) minmax(0, 1fr) var(--zones-width); }
    .shell__zones { display: block; overflow-y: auto; overscroll-behavior: contain; scrollbar-gutter: stable; scrollbar-width: thin; scrollbar-color: var(--color-border-strong) transparent; padding: var(--space-6) var(--space-5) calc(var(--space-6) + env(safe-area-inset-bottom)); }
}

@media (max-width: 72rem) {
    .shell__main { padding-inline: var(--space-6); }
}

@media (max-width: 48rem) {
    .shell { grid-template-columns: minmax(0, 1fr); }
    .shell__rail { display: none; }
    .shell__strip { display: block; padding-bottom: var(--space-4); border-bottom: var(--border-width) solid var(--color-border); }
    .shell__main { gap: var(--space-4); padding: var(--space-4) var(--space-4) calc(var(--tab-bar-height) + var(--space-6)); }
    .shell__main :deep(h1) { font-size: 1.6rem; }

    .shell__tabs {
        position: fixed;
        right: 0;
        bottom: 0;
        left: 0;
        z-index: var(--z-nav);
        display: grid;
        grid-template-columns: repeat(5, minmax(2.75rem, auto));
        column-gap: var(--space-1);
        padding: var(--space-1) var(--space-1) calc(var(--space-1) + env(safe-area-inset-bottom));
        border-top: var(--border-width) solid var(--color-border);
        background: color-mix(in oklch, var(--color-surface) 94%, transparent);
        backdrop-filter: blur(0.75rem);
    }

    .shell__tab { display: flex; flex-direction: column; align-items: center; gap: 0.125rem; padding: var(--space-2) 0; border: none; border-top: 0.125rem solid transparent; background: none; color: var(--color-subtle); font: inherit; font-size: var(--font-size-xs); font-weight: 500; text-decoration: none; cursor: pointer; }
    .shell__tab--active { border-top-color: var(--color-accent); color: var(--color-ink); }
    .shell__tab--active svg { color: var(--color-accent); }
}

.shell--bare { grid-template-columns: minmax(0, 1fr); }
.shell--bare .shell__rail, .shell--bare .shell__strip, .shell--bare .shell__tabs, .shell--bare .section-tabs { display: none; }
.shell--bare .shell__main { padding-bottom: calc(var(--space-7) + env(safe-area-inset-bottom)); }
</style>

<style>
html { --tab-bar-height: calc(4rem + env(safe-area-inset-bottom)); }

@media (max-width: 48rem) {
    html:where([data-tabbing]:has(.shell:not(.shell--bare))) { scroll-padding-bottom: calc(var(--tab-bar-height) + var(--space-2)); }
    html:where([data-tabbing]:has(.brain-dump--floating)) { scroll-padding-bottom: calc(var(--tab-bar-height) + 3.5rem + 2 * var(--space-2)); }
    html:where([data-tabbing]:has(.brain-dump--floating:focus, .shell__tabs :focus)) { scroll-padding-bottom: 0; }
}
</style>
