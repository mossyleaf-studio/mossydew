<script setup lang="ts">
import { CircleCheckBig, Info, TriangleAlert, X } from '../../icons.ts';
import { ToastAction, ToastClose, ToastDescription, ToastProvider, ToastRoot, ToastViewport } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { useToast } from '../../composables/useToast.ts';

const { t } = useI18n();
const route = useRoute();
const { toasts, dismiss, act } = useToast();
const ICONS = { success: CircleCheckBig, error: TriangleAlert, info: Info };
</script>

<template>
    <ToastProvider :label="t('ui.toast.label')" swipe-direction="right">
        <ToastRoot
            v-for="toast in toasts"
            :key="toast.id"
            :duration="toast.duration"
            :type="toast.type === 'error' ? 'foreground' : 'background'"
            :class="['toast', `toast--${toast.type}`]"
            data-test="toast"
            @update:open="(open) => !open && dismiss(toast.id)"
        >
            <component :is="ICONS[toast.type]" class="toast__icon" size="1.25rem" aria-hidden="true" />
            <ToastDescription class="toast__message" :title="route.name === 'focus' && toast.action ? toast.message : undefined">{{ toast.message }}</ToastDescription>
            <ToastAction v-if="toast.action" class="toast__action" :alt-text="toast.action.label!" @click="act(toast)">{{ toast.action.label }}</ToastAction>
            <ToastClose class="toast__close" :aria-label="t('common.close')"><X size="1rem" aria-hidden="true" /></ToastClose>
        </ToastRoot>
        <ToastViewport :class="['toast-host', { 'toast-host--top': route.name === 'focus' }]" />
    </ToastProvider>
</template>

<style>
.toast-host { position: fixed; right: var(--space-4); bottom: calc(var(--space-4) + env(safe-area-inset-bottom)); z-index: var(--z-toast); display: flex; flex-direction: column; gap: var(--space-2); width: min(20rem, calc(100vw - 2 * var(--space-4))); margin: 0; padding: 0; list-style: none; outline: none; }
.toast { display: flex; align-items: flex-start; gap: var(--space-3); padding: var(--space-3) var(--space-4); border-radius: var(--radius); background: var(--color-surface); color: var(--color-ink); box-shadow: var(--shadow); }
.toast__icon { flex-shrink: 0; margin-top: calc((1lh - 1.25rem) / 2); }
.toast--success .toast__icon { color: var(--color-success); }
.toast--error .toast__icon { color: var(--color-danger); }
.toast--info .toast__icon { color: var(--color-info); }
.toast__message { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.toast-host--top .toast:has(.toast__action) .toast__message { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; }
.toast__action { flex-shrink: 0; min-width: 2.75rem; min-height: 2.75rem; margin-block: -0.625rem; padding: 0; border: none; border-radius: var(--radius); background: none; color: var(--color-accent-strong); font: inherit; font-weight: 600; text-decoration: underline; cursor: pointer; }
.toast__action:hover { background: var(--color-hover); }
.toast__action:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.toast__close { display: inline-flex; flex-shrink: 0; align-items: center; justify-content: center; width: 2.75rem; height: 2.75rem; margin: -0.625rem -0.75rem -0.625rem 0; border: none; border-radius: var(--radius); background: none; color: var(--color-muted); cursor: pointer; }
.toast__close:hover { color: var(--color-ink); }
.toast__close:focus-visible { outline: none; box-shadow: var(--focus-ring); }
@media (hover: hover) { .toast__close:hover { background: var(--color-hover); } }
@media (width > 48rem) { html:not([data-adhd="on"]) .toast__close { width: auto; height: auto; margin: 0.25rem 0 0; } }
.toast[data-state="open"] { animation: toast-in var(--transition); }
.toast[data-state="closed"] { animation: toast-out var(--transition); }
.toast[data-swipe="move"] { transform: translateX(var(--reka-toast-swipe-move-x)); }
@keyframes toast-in { from { opacity: 0; transform: translateY(0.5rem); } }
@keyframes toast-out { to { opacity: 0; transform: translateY(0.5rem); } }
@media (max-width: 48rem) { .toast-host { bottom: calc(var(--tab-bar-height) + var(--space-2)); } }
.toast-host.toast-host--top { top: calc(var(--space-4) + env(safe-area-inset-top)); right: 0; bottom: auto; left: 0; margin-inline: auto; }
.toast-host--top .toast[data-state="open"] { animation-name: toast-in-top; }
.toast-host--top .toast[data-state="closed"] { animation-name: toast-out-top; }
@keyframes toast-in-top { from { opacity: 0; transform: translateY(-0.5rem); } }
@keyframes toast-out-top { to { opacity: 0; transform: translateY(-0.5rem); } }
</style>
