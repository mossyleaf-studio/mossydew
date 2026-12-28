<script setup lang="ts">
import { computed, useId } from 'vue';
import { ChevronRight } from '../../icons.ts';

const props = withDefaults(defineProps<{
    title: string;
    count?: number | null;
}>(), { count: null });
const open = defineModel<boolean | null>('open', { default: null });
const foldable = computed(() => open.value !== null);
const contentId = useId();
const toggleLabel = computed(() => (props.count === null ? props.title : `${props.title}, ${props.count}`));
</script>

<template>
    <section class="page-section">
        <header class="page-section__header">
            <h2 class="page-section__title">
                <button v-if="foldable" type="button" class="page-section__toggle" :aria-expanded="open ?? undefined" :aria-controls="open ? contentId : undefined" :aria-label="toggleLabel" @click="open = !open">
                    <ChevronRight size="0.875rem" :class="['page-section__chevron', { 'page-section__chevron--open': open }]" aria-hidden="true" />{{ title }}<span v-if="count !== null" class="page-section__count tabular">{{ count }}</span>
                </button>
                <template v-else>{{ title }}<span v-if="count !== null" class="page-section__count tabular">{{ count }}</span></template>
            </h2>
            <slot name="actions" />
        </header>
        <div v-if="foldable && open" :id="contentId" class="page-section__content"><slot /></div>
        <slot v-else-if="!foldable" />
    </section>
</template>

<style scoped>
.page-section { display: flex; flex-direction: column; gap: var(--space-3); }
.page-section__header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); min-height: 2.25rem; }
.page-section__title { display: flex; align-items: baseline; gap: var(--space-2); color: var(--color-muted); font-size: var(--font-size-xs); letter-spacing: var(--tracking-caps); text-transform: uppercase; }
.page-section__count { color: var(--color-subtle); font-weight: 400; }
.page-section__toggle { display: inline-flex; align-items: center; gap: var(--space-2); min-height: 2.75rem; padding: 0; border: none; border-radius: var(--radius); background: none; color: inherit; font: inherit; letter-spacing: inherit; text-transform: inherit; cursor: pointer; }
@media (hover: hover) { .page-section__toggle:hover { color: var(--color-ink); } }
.page-section__toggle:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.page-section__chevron { transition: transform var(--transition); }
.page-section__chevron--open { transform: rotate(90deg); }
.page-section__content { display: flex; flex-direction: column; gap: var(--space-3); }
</style>
