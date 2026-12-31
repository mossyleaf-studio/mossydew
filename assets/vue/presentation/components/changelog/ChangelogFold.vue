<script setup lang="ts">
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui';
import { ChevronDown } from '../../icons.ts';

defineProps<{
    title: string;
    level: 2 | 3;
    defaultOpen: boolean;
    meta?: string;
}>();
</script>

<template>
    <CollapsibleRoot :default-open="defaultOpen" :class="['fold', `fold--${level}`]">
        <component :is="`h${level}`" class="fold__heading">
            <CollapsibleTrigger class="fold__trigger">
                <ChevronDown class="fold__chevron" size="1.125rem" :stroke-width="2" aria-hidden="true" />
                <span class="fold__title">{{ title }}</span>
                <span v-if="meta" class="fold__meta">{{ meta }}</span>
            </CollapsibleTrigger>
        </component>
        <CollapsibleContent>
            <div class="fold__content"><slot /></div>
        </CollapsibleContent>
    </CollapsibleRoot>
</template>

<style scoped>
.fold--2 { border: var(--border-width) solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); }
.fold__heading { margin: 0; font-size: var(--font-size-md); }
.fold__trigger { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); width: 100%; min-height: 2.75rem; padding: var(--space-2) 0; border: none; border-radius: var(--radius); background: none; color: var(--color-ink); font: inherit; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.fold--2 > .fold__heading > .fold__trigger { padding-inline: var(--space-4); }
@media (hover: hover) { .fold__trigger:hover { background: var(--color-hover); } }
.fold__chevron { flex-shrink: 0; color: var(--color-muted); transition: transform var(--transition); }
.fold__trigger[data-state='open'] .fold__chevron { transform: rotate(180deg); }
.fold__title { min-width: 0; }
.fold__meta { color: var(--color-muted); font-size: var(--font-size-sm); font-weight: 400; }
.fold--2 > [data-state] > .fold__content { padding: 0 var(--space-4) var(--space-3); }
.fold__content { display: flex; flex-direction: column; gap: var(--space-2); }
</style>
