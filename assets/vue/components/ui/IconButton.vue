<script setup>
import { TooltipArrow, TooltipContent, TooltipPortal, TooltipRoot, TooltipTrigger } from 'reka-ui';
import { ignoreWhenUnavailable } from '../../composables/unavailableClick.js';

defineOptions({ inheritAttrs: false });

defineProps({
    icon: { type: [Object, Function], required: true },
    label: { type: String, required: true },
    variant: { type: String, default: 'default' },
    pressed: { type: Boolean, default: undefined },
    disabled: { type: Boolean, default: false },
});
</script>

<template>
    <TooltipRoot>
        <TooltipTrigger as-child>
            <button type="button" :class="['icon-button', `icon-button--${variant}`]" :aria-label="label" :aria-pressed="pressed" :aria-disabled="disabled || undefined" @click.capture="ignoreWhenUnavailable" v-bind="$attrs">
                <component :is="icon" size="1.125rem" :stroke-width="2" aria-hidden="true" />
            </button>
        </TooltipTrigger>
        <TooltipPortal>
            <TooltipContent class="icon-button__tooltip" side="top" :side-offset="4">
                {{ label }}
                <TooltipArrow class="icon-button__arrow" :width="8" :height="4" />
            </TooltipContent>
        </TooltipPortal>
    </TooltipRoot>
</template>

<style scoped>
.icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    border: var(--border-width) solid transparent;
    border-radius: var(--radius);
    background: none;
    color: var(--color-muted);
    cursor: pointer;
    transition: color var(--transition), background var(--transition), border-color var(--transition);
}

.icon-button:hover:not([aria-disabled="true"]) { color: var(--color-ink); background: var(--color-bg); border-color: var(--color-border); }
.icon-button[aria-pressed="true"] { color: var(--color-accent); }
.icon-button--danger:hover:not([aria-disabled="true"]) { color: var(--color-danger); background: var(--color-danger-soft); border-color: transparent; }
.icon-button[aria-disabled="true"] { opacity: 0.35; cursor: not-allowed; }
</style>

<style>
.icon-button__tooltip { z-index: var(--z-tooltip); padding: var(--space-1) var(--space-2); border-radius: var(--radius-inner); background: var(--color-ink); color: var(--color-surface); font-size: var(--font-size-sm); animation: fade-in var(--transition); }
.icon-button__arrow { fill: var(--color-ink); }
</style>
