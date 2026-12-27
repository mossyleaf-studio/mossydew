<script setup lang="ts">
import type { ButtonVariant } from './buttonVariant.ts';
import {
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogOverlay,
    AlertDialogPortal,
    AlertDialogRoot,
    AlertDialogTitle,
} from 'reka-ui';
import { ref, watch, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from './BaseButton.vue';
import IconButton from './IconButton.vue';

const { t } = useI18n();

withDefaults(defineProps<{
    label: string;
    title?: string | undefined;
    confirmLabel: string;
    consequence?: string | undefined;
    message: string;
    icon?: Component | null;
    shortLabel?: string | undefined;
    variant?: ButtonVariant;
    confirmVariant?: ButtonVariant;
    disabled?: boolean;
}>(), { title: undefined, consequence: undefined, icon: null, shortLabel: undefined, variant: 'ghost', confirmVariant: 'danger' });
const emit = defineEmits<{ open: []; confirm: []; closeAutoFocus: [event: Event] }>();

const open = ref(false);
watch(open, (opened) => { if (opened) emit('open'); });
</script>

<template>
    <BaseButton v-if="variant === 'danger-text'" variant="danger-text" :disabled="disabled" :aria-label="label" aria-haspopup="dialog" @click="open = true">
        <component :is="icon" v-if="icon" size="1rem" aria-hidden="true" />
        <span :class="{ 'confirm-dialog__long': shortLabel }">{{ label }}</span>
        <span v-if="shortLabel" class="confirm-dialog__short">{{ shortLabel }}</span>
    </BaseButton>
    <IconButton v-else-if="icon" :icon="icon" :label="label" variant="danger" :disabled="disabled" aria-haspopup="dialog" @click="open = true" />
    <BaseButton v-else :variant="variant" :disabled="disabled" :aria-label="title" aria-haspopup="dialog" @click="open = true">{{ label }}</BaseButton>
    <AlertDialogRoot v-model:open="open">
        <AlertDialogPortal>
            <AlertDialogOverlay class="modal">
                <AlertDialogContent class="modal__panel modal__panel--ask" @close-auto-focus="emit('closeAutoFocus', $event)">
                    <AlertDialogTitle class="modal__title">{{ t('ui.confirm.title', { action: title ?? label }) }}</AlertDialogTitle>
                    <AlertDialogDescription as="div" class="modal__text">
                        <p v-if="consequence" class="modal__consequence">{{ consequence }}</p>
                        <p class="modal__question">{{ message }}</p>
                    </AlertDialogDescription>
                    <div class="actions-row modal__answers">
                        <AlertDialogCancel as-child><BaseButton variant="ghost">{{ t('common.cancel') }}</BaseButton></AlertDialogCancel>
                        <AlertDialogAction as-child><BaseButton :variant="confirmVariant" @click="emit('confirm')">{{ confirmLabel }}</BaseButton></AlertDialogAction>
                    </div>
                </AlertDialogContent>
            </AlertDialogOverlay>
        </AlertDialogPortal>
    </AlertDialogRoot>
</template>

<style>
.confirm-dialog__short { display: none; }

@media (max-width: 48rem) {
    .confirm-dialog__long { display: none; }
    .confirm-dialog__short { display: inline; }
}
</style>
