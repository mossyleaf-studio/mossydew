<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { mysteriesEnabled } from '../../../application/useMysteries.ts';
import { sectionOf } from './sections.ts';

const { t } = useI18n();
const route = useRoute();
const strip = ref<HTMLElement | null>(null);
const section = computed(() => sectionOf(route.path, mysteriesEnabled.value));

watch(() => route.path, async () => {
    await nextTick();
    strip.value?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}, { immediate: true });
</script>

<template>
    <nav v-if="section" ref="strip" class="section-tabs" :aria-label="t(section.name)">
        <RouterLink v-for="tab in section.tabs" :key="tab.to" :to="tab.to" class="section-tabs__link">{{ t(tab.label) }}</RouterLink>
    </nav>
</template>

<style scoped>
.section-tabs { display: flex; flex-shrink: 0; gap: var(--space-1); overflow-x: auto; scrollbar-width: none; }
.section-tabs::-webkit-scrollbar { display: none; }
.section-tabs__link { display: inline-flex; flex-shrink: 0; align-items: center; min-height: 2.75rem; padding: 0 var(--space-3); border-radius: var(--radius); color: var(--color-muted); font-weight: 500; text-decoration: none; white-space: nowrap; }
@media (hover: hover) { .section-tabs__link:hover { color: var(--color-ink); background: var(--color-hover); } }
.section-tabs__link[aria-current="page"] { color: var(--color-ink); background: var(--color-accent-soft); }
.section-tabs__link:focus-visible { outline-offset: -0.125rem; }
</style>
