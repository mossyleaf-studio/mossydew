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
import { useI18n } from 'vue-i18n';
import BaseButton from './BaseButton.vue';

const { t } = useI18n();

withDefaults(defineProps<{
    action: string;
    consequence?: string | undefined;
    message: string;
    confirmLabel: string;
    confirmVariant?: ButtonVariant;
}>(), { consequence: undefined, confirmVariant: 'danger' });
const emit = defineEmits<{ confirm: []; closeAutoFocus: [event: Event] }>();
const open = defineModel<boolean>('open', { required: true });
</script>

<template>
    <AlertDialogRoot v-model:open="open">
        <AlertDialogPortal>
            <AlertDialogOverlay class="modal">
                <AlertDialogContent class="modal__panel modal__panel--ask" @close-auto-focus="emit('closeAutoFocus', $event)">
                    <AlertDialogTitle class="modal__title">{{ t('ui.confirm.title', { action }) }}</AlertDialogTitle>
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
