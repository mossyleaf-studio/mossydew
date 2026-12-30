<script setup lang="ts">
import type { ButtonVariant } from './buttonVariant.ts';
import { ref, watch, type Component } from 'vue';
import BaseButton from './BaseButton.vue';
import ConfirmDialog from './ConfirmDialog.vue';
import IconButton from './IconButton.vue';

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
    <ConfirmDialog v-model:open="open" :action="title ?? label" :consequence="consequence" :message="message" :confirm-label="confirmLabel" :confirm-variant="confirmVariant" @confirm="emit('confirm')" @close-auto-focus="emit('closeAutoFocus', $event)" />
</template>

<style>
.confirm-dialog__short { display: none; }

@media (max-width: 48rem) {
    .confirm-dialog__long { display: none; }
    .confirm-dialog__short { display: inline; }
}
</style>
