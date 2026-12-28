<script setup lang="ts">
import { computed, useId } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ChevronDown, ChevronRight, Grid2x2, Inbox, Plus, Settings, Sprout, Sun, Trophy, Users } from '../../icons.ts';
import { useI18n } from 'vue-i18n';
import IconButton from '../ui/IconButton.vue';
import { projectsFolded } from '../../composables/useProjectsFolded.ts';
import { useProjects } from '../../composables/useProjects.ts';
import { entryOf } from './sections.ts';

const emit = defineEmits<{ 'new-project': [] }>();

const { t } = useI18n();
const { projects, known } = useProjects();
const route = useRoute();
const listId = useId();

const TOP = [
    { to: '/', icon: Sun, label: 'nav.today' },
    { to: '/inbox', icon: Inbox, label: 'nav.inbox' },
    { to: '/matrix', icon: Grid2x2, label: 'nav.tasks' },
];

const BOTTOM = [
    [
        { to: '/greenhouse', icon: Sprout, label: 'nav.garden' },
        { to: '/stats', icon: Trophy, label: 'nav.progress' },
    ],
    [
        { to: '/friends', icon: Users, label: 'nav.friends' },
        { to: '/settings', icon: Settings, label: 'nav.settings' },
    ],
];

const active = computed(() => entryOf(route.path));
const shown = computed(() => (projectsFolded.value ? projects.value.filter((project) => route.path === `/projects/${project.id}`) : projects.value));

function toggle() {
    projectsFolded.value = !projectsFolded.value;
}
</script>

<template>
    <div class="nav-menu">
        <RouterLink to="/" class="nav-menu__brand">mossydew</RouterLink>
        <slot />
        <ul class="nav-menu__links">
            <li v-for="link in TOP" :key="link.to">
                <RouterLink :to="link.to" :class="['nav-menu__link', { 'nav-menu__link--active': active === link.to }]" data-test="nav-entry">
                    <component :is="link.icon" class="nav-menu__icon" size="1.125rem" :stroke-width="1.75" aria-hidden="true" />{{ t(link.label) }}
                </RouterLink>
            </li>
        </ul>
        <div class="nav-menu__projects">
            <div class="nav-menu__projects-header">
                <button type="button" class="nav-menu__toggle" :aria-expanded="!projectsFolded" :aria-controls="listId" @click="toggle">
                    <component :is="projectsFolded ? ChevronRight : ChevronDown" size="0.875rem" :stroke-width="2" aria-hidden="true" />{{ t('nav.projects') }}
                </button>
                <IconButton :icon="Plus" :label="t('projects.new')" @click="emit('new-project')" />
            </div>
            <p v-if="!projectsFolded && known && !projects.length" class="nav-menu__hint">{{ t('nav.noProjects') }}</p>
            <ul :id="listId" class="nav-menu__links">
                <li v-for="project in shown" :key="project.id">
                    <RouterLink :to="`/projects/${project.id}`" class="nav-menu__link nav-menu__link--project" active-class="nav-menu__link--active" :style="{ '--project': `var(--project-${project.color})` }">
                        <span class="nav-menu__project-name" :title="project.name">{{ project.name }}</span>
                        <span v-if="project.openTasks" class="nav-menu__count tabular">{{ project.openTasks }}</span>
                    </RouterLink>
                </li>
                <li v-if="!projectsFolded">
                    <RouterLink to="/projects" class="nav-menu__link nav-menu__link--all" exact-active-class="nav-menu__link--active">{{ t('nav.allProjects') }}</RouterLink>
                </li>
            </ul>
        </div>
        <ul v-for="(group, index) in BOTTOM" :key="group[0]?.to" :class="['nav-menu__links', { 'nav-menu__links--secondary': index === 0 }]">
            <li v-for="link in group" :key="link.to">
                <RouterLink :to="link.to" :class="['nav-menu__link', { 'nav-menu__link--active': active === link.to }]" data-test="nav-entry">
                    <component :is="link.icon" class="nav-menu__icon" size="1.125rem" :stroke-width="1.75" aria-hidden="true" />{{ t(link.label) }}
                </RouterLink>
            </li>
        </ul>
    </div>
</template>

<style scoped>
.nav-menu { display: flex; flex: 1; flex-direction: column; gap: var(--space-6); min-height: 100%; }
.nav-menu__brand { padding: 0 var(--space-3); color: var(--color-ink); font-family: var(--font-display); font-weight: var(--font-display-weight); font-size: 1.6rem; line-height: 1; text-decoration: none; }
.nav-menu__links { display: flex; flex-direction: column; gap: var(--space-1); margin: 0; padding: 0; list-style: none; }
.nav-menu__links--secondary { margin-top: auto; }

.nav-menu__link {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 2.75rem;
    padding: var(--space-2) var(--space-3);
    border-left: 0.125rem solid transparent;
    color: var(--color-muted);
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    transition: color var(--transition), background var(--transition), border-color var(--transition);
}

.nav-menu__link:hover { color: var(--color-ink); background: var(--color-bg); }
.nav-menu__link--active { color: var(--color-ink); background: var(--color-accent-soft); border-left-color: var(--color-accent); }
.nav-menu__icon { flex-shrink: 0; color: var(--color-subtle); transition: color var(--transition); }
.nav-menu__link:hover .nav-menu__icon { color: var(--color-ink); }
.nav-menu__link--active .nav-menu__icon { color: var(--color-accent); }

.nav-menu__link--project { --project: var(--color-border-strong); }
.nav-menu__link--project::before { content: ""; flex-shrink: 0; width: 0.5rem; height: 0.5rem; margin: 0 0.3125rem; border-radius: 50%; background: var(--project); }
.nav-menu__project-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nav-menu__count { color: var(--color-subtle); font-size: var(--font-size-sm); }

.nav-menu__projects { display: flex; flex-direction: column; gap: var(--space-1); }
.nav-menu__projects-header { display: flex; align-items: center; justify-content: space-between; padding-left: var(--space-3); }
.nav-menu__toggle { display: flex; flex: 1; align-items: center; gap: var(--space-2); min-height: 2.75rem; padding: 0; border: none; background: none; color: var(--color-subtle); font: inherit; font-size: var(--font-size-xs); font-weight: 600; text-align: left; cursor: pointer; }
@media (hover: hover) { .nav-menu__toggle:hover { color: var(--color-ink); } }
.nav-menu__toggle:focus-visible { outline-offset: -0.125rem; }
.nav-menu__projects-header :deep(.icon-button) { width: 2.75rem; height: 2.75rem; }
.nav-menu__link--all::before { content: ""; flex-shrink: 0; width: 1.125rem; }
.nav-menu__hint { padding: 0 var(--space-3); color: var(--color-subtle); font-size: var(--font-size-sm); }
</style>
