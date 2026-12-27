<script setup lang="ts">
import type { ButtonVariant } from './buttonVariant.ts';
import { ignoreWhenUnavailable } from '../../composables/unavailableClick.ts';

withDefaults(defineProps<{
    variant?: ButtonVariant;
    type?: 'button' | 'submit' | 'reset';
    loading?: boolean;
    disabled?: boolean;
    href?: string | null;
}>(), { variant: 'primary', type: 'button', href: null });
</script>

<template>
    <a v-if="href" :href="href" :class="['button', `button--${variant}`]"><slot /></a>
    <button v-else :type="type" :class="['button', `button--${variant}`]" :aria-disabled="disabled || loading || undefined" :aria-busy="loading || undefined" @click.capture="ignoreWhenUnavailable">
        <span v-if="loading" class="spinner" aria-hidden="true" />
        <slot />
    </button>
</template>

<style scoped>
.button {
    --lip-color: var(--color-border-strong);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    max-width: 100%;
    min-height: 2.375rem;
    padding: var(--space-2) var(--space-4);
    border: var(--border-width) solid transparent;
    border-radius: var(--radius);
    box-shadow: 0 var(--lip) 0 var(--lip-color);
    font-family: var(--font-button);
    font-weight: 600;
    font-size: var(--font-size-md);
    text-decoration: none;
    overflow-wrap: anywhere;
    cursor: pointer;
    transition: transform 90ms ease, box-shadow 90ms ease, background var(--transition), border-color var(--transition), color var(--transition), opacity var(--transition);
}

.button:active:not([aria-disabled="true"]) { transform: translateY(var(--lip)); box-shadow: 0 0 0 var(--lip-color); }
.button[aria-disabled="true"] { opacity: 0.5; cursor: not-allowed; }

.button--primary { --lip-color: var(--color-accent-strong); background: var(--color-accent); color: var(--color-on-accent); }
.button--primary:hover:not([aria-disabled="true"]) { background: var(--color-accent-strong); }

.button--secondary { background: var(--color-surface); border-color: var(--color-border-strong); color: var(--color-ink); }
.button--secondary:hover:not([aria-disabled="true"]) { border-color: var(--color-ink); }

.button--danger { background: var(--color-surface); border-color: var(--color-danger); color: var(--color-danger); }
.button--danger:hover:not([aria-disabled="true"]) { background: var(--color-danger-soft); }

.button--danger-text { background: none; box-shadow: none; color: var(--color-danger); }
.button--danger-text:hover:not([aria-disabled="true"]) { background: var(--color-danger-soft); }

.button--ghost { min-height: auto; padding: var(--space-1) var(--space-2); background: none; box-shadow: none; color: var(--color-muted); font-weight: 500; }
.button--ghost:active:not([aria-disabled="true"]) { transform: none; }
.button--ghost:hover:not([aria-disabled="true"]) { color: var(--color-ink); text-decoration: underline; text-underline-offset: 0.1875rem; }

</style>
