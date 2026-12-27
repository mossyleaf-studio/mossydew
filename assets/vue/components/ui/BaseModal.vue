<script setup lang="ts">
import { X } from '../../icons.ts';
import {
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogOverlay,
    AlertDialogPortal,
    AlertDialogRoot,
    AlertDialogTitle,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogOverlay,
    DialogPortal,
    DialogRoot,
    DialogTitle,
} from 'reka-ui';
import { nextTick, onScopeDispose, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from './BaseButton.vue';
import { ignoreToasts } from '../../composables/ignoreToasts.ts';
import { ignoreWhenUnavailable } from '../../composables/unavailableClick.ts';

const CONTROLS = ':is(input, textarea, button, [role="combobox"]):not(:disabled, [aria-disabled="true"])';

const { t } = useI18n();

const props = withDefaults(defineProps<{
    title: string;
    name?: string | null | undefined;
    wide?: boolean;
    changed?: boolean;
    locked?: boolean;
}>(), { name: null });
const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{ closeAutoFocus: [event: Event] }>();

const asking = ref(false);
const frame = ref<{ top?: string; height?: string; bottom?: string }>({});
let panel: HTMLElement | null = null;
let lastFocused: HTMLElement | null = null;
let onDiscard: (() => void) | null = null;
let discarded = false;

function close() {
    open.value = false;
}

function leave(then: () => void) {
    if (props.locked) return;
    if (!props.changed) return then();
    onDiscard = then;
    asking.value = true;
}

function request(value: boolean) {
    if (value) open.value = true;
    else leave(close);
}

function discard() {
    discarded = true;
}

function answered(event: Event) {
    event.preventDefault();
    if (!discarded) {
        (lastFocused?.isConnected ? lastFocused : panel)?.focus();
        return;
    }
    discarded = false;
    onDiscard?.();
    if (onDiscard !== close) nextTick(() => panel?.querySelector<HTMLElement>(`.modal__body ${CONTROLS}`)?.focus());
}

function guard(event: Event) {
    if (props.locked) event.preventDefault();
}

function focusFirstField(event: Event) {
    panel = event.target as HTMLElement;
    const field = panel.querySelector<HTMLElement>(`.modal__body ${CONTROLS}`) ?? panel.querySelector<HTMLElement>(`.modal__footer ${CONTROLS}`);
    if (field) {
        event.preventDefault();
        field.focus();
    }
}

function follow() {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const { scale, offsetTop, height } = viewport;
    frame.value = scale > 1.01 ? {} : { top: `${offsetTop}px`, height: `${height}px`, bottom: 'auto' };
    nextTick(() => {
        const focused = document.activeElement;
        if (panel?.contains(focused)) focused?.scrollIntoView({ block: 'nearest' });
    });
}

function unfollow() {
    window.visualViewport?.removeEventListener('resize', follow);
    window.visualViewport?.removeEventListener('scroll', follow);
}

watch(open, (value) => {
    unfollow();
    if (!value) {
        asking.value = false;
        return;
    }
    if (!window.visualViewport) return;
    follow();
    window.visualViewport.addEventListener('resize', follow);
    window.visualViewport.addEventListener('scroll', follow);
}, { immediate: true });

onScopeDispose(unfollow);

defineExpose({ leave });
</script>

<template>
    <DialogRoot :open="open" @update:open="request">
        <DialogPortal>
            <DialogOverlay class="modal modal--sheet" :style="frame">
                <DialogContent
                    :class="['modal__panel', 'modal__panel--sheet', { 'modal__panel--wide': wide }]"
                    v-bind="name ? {} : { 'aria-describedby': undefined }"
                    @open-auto-focus="focusFirstField"
                    @focusin="lastFocused = $event.target"
                    @escape-key-down="guard"
                    @interact-outside="ignoreToasts($event), guard($event)"
                    @close-auto-focus="emit('closeAutoFocus', $event)"
                >
                    <header class="modal__header">
                        <div class="modal__heading">
                            <DialogTitle class="modal__title">{{ title }}</DialogTitle>
                            <DialogDescription v-if="name" class="modal__name" :title="name">{{ name }}</DialogDescription>
                        </div>
                        <DialogClose class="modal__close" :aria-disabled="locked || undefined" @click.capture="ignoreWhenUnavailable" :aria-label="t('common.close')"><X size="1.125rem" aria-hidden="true" /></DialogClose>
                    </header>
                    <div class="modal__body"><slot /></div>
                    <footer v-if="$slots['footer']" class="modal__footer"><slot name="footer" /></footer>
                </DialogContent>
            </DialogOverlay>
        </DialogPortal>
    </DialogRoot>
    <AlertDialogRoot v-model:open="asking">
        <AlertDialogPortal>
            <AlertDialogOverlay class="modal">
                <AlertDialogContent class="modal__panel modal__panel--ask" @close-auto-focus="answered">
                    <AlertDialogTitle class="modal__title">{{ t('ui.unsaved.title') }}</AlertDialogTitle>
                    <AlertDialogDescription class="modal__question">{{ t('ui.unsaved.message', { name: name ?? title }) }}</AlertDialogDescription>
                    <div class="actions-row modal__answers">
                        <AlertDialogCancel as-child><BaseButton variant="ghost">{{ t('ui.unsaved.keep') }}</BaseButton></AlertDialogCancel>
                        <AlertDialogAction as-child><BaseButton variant="danger" @click="discard">{{ t('ui.unsaved.discard') }}</BaseButton></AlertDialogAction>
                    </div>
                </AlertDialogContent>
            </AlertDialogOverlay>
        </AlertDialogPortal>
    </AlertDialogRoot>
</template>
