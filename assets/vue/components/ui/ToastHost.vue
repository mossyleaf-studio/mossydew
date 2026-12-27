<script setup>
import { X } from '../../icons.js';
import { ToastAction, ToastClose, ToastDescription, ToastProvider, ToastRoot, ToastViewport } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { useToast } from '../../composables/useToast.js';

const { t } = useI18n();
const route = useRoute();
const { toasts, dismiss, act } = useToast();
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
            <ToastDescription class="toast__message">{{ toast.message }}</ToastDescription>
            <ToastAction v-if="toast.action" class="toast__action" :alt-text="toast.action.label" @click="act(toast)">{{ toast.action.label }}</ToastAction>
            <ToastClose class="toast__close" :aria-label="t('common.close')"><X size="1rem" aria-hidden="true" /></ToastClose>
        </ToastRoot>
        <ToastViewport :class="['toast-host', { 'toast-host--top': route.name === 'focus' }]" />
    </ToastProvider>
</template>

<style>
.toast-host { position: fixed; right: var(--space-4); bottom: calc(var(--space-4) + env(safe-area-inset-bottom)); z-index: var(--z-toast); display: flex; flex-direction: column; gap: var(--space-2); width: min(24rem, calc(100vw - 2 * var(--space-4))); margin: 0; padding: 0; list-style: none; outline: none; }
.toast { display: flex; align-items: flex-start; gap: var(--space-3); padding: var(--space-3) var(--space-4); border-left: 0.25rem solid var(--color-accent); border-radius: var(--radius); background: var(--color-surface); color: var(--color-ink); box-shadow: var(--shadow); }
.toast--error { border-left-color: var(--color-danger); }
.toast__message { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.toast:has(.toast__action) .toast__message { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; }
.toast__action { min-height: 2.75rem; padding: 0 var(--space-3); border: none; border-radius: var(--radius); background: none; color: var(--color-accent-strong); font: inherit; font-weight: 600; cursor: pointer; }
.toast__action:hover { background: var(--color-hover); }
.toast__action:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.toast:has(.toast__action) { align-items: center; }
.toast__close { display: inline-flex; border: none; background: none; color: var(--color-muted); cursor: pointer; }
.toast__close:hover { color: var(--color-ink); }
[data-adhd="on"] .toast__close { flex-shrink: 0; align-items: center; justify-content: center; width: 2.75rem; height: 2.75rem; margin: -0.625rem -0.75rem -0.625rem 0; border-radius: var(--radius); }
[data-adhd="on"] .toast__close:focus-visible { outline: none; box-shadow: var(--focus-ring); }
@media (hover: hover) { [data-adhd="on"] .toast__close:hover { background: var(--color-hover); } }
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
