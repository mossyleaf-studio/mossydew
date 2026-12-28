<script setup lang="ts">
import { ref } from 'vue';
import PageFailure from './PageFailure.vue';

withDefaults(defineProps<{
    title: string;
    subtitle?: string | null;
    tone?: string | null;
}>(), { subtitle: null, tone: null });
const heading = ref<HTMLElement | null>(null);
defineExpose({ title: heading });
</script>

<template>
    <header class="page-header" :style="tone ? { '--tone': tone } : undefined">
        <div class="page-header__text">
            <h1 ref="heading" tabindex="-1" :class="['page-header__title', { 'page-header__title--toned': tone }]">{{ title }}</h1>
            <p v-if="subtitle" class="page-header__subtitle">{{ subtitle }}</p>
        </div>
        <div v-if="$slots['default']" class="page-header__actions"><slot /></div>
    </header>
    <PageFailure />
</template>

<style scoped>
.page-header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: var(--space-3); padding-bottom: var(--space-4); border-bottom: var(--border-width) solid var(--color-border); }
.page-header__text { display: flex; flex-direction: column; gap: var(--space-1); min-width: 0; }
.page-header__title { overflow-wrap: anywhere; }
.page-header__title:focus { outline: none; }
.page-header__title--toned { color: var(--tone); }
.page-header__subtitle { color: var(--color-muted); overflow-wrap: anywhere; }
.page-header__actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--space-1); min-height: 2.75rem; }
.page-header__actions :deep(.button) { min-height: 2.75rem; }
.page-header__actions :deep(.button--danger-text + *) { margin-inline-start: var(--space-4); }
.page-header__actions:empty { display: none; }

@media (max-width: 48rem) {
    .page-header__actions:not(:has(> :not([data-wide-only]))) { display: none; }
}
</style>
