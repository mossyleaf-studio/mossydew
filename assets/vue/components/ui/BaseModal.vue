<script setup>
import { X } from '../../icons.js';
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { ignoreWhenUnavailable } from '../../composables/unavailableClick.js';

const { t } = useI18n();

const props = defineProps({
    title: { type: String, required: true },
    locked: { type: Boolean, default: false },
});
const open = defineModel('open', { type: Boolean, required: true });
const emit = defineEmits(['closeAutoFocus']);

function guard(event) {
    if (props.locked) event.preventDefault();
}

function focusFirstField(event) {
    const field = event.target.querySelector('.modal__body :is(input, textarea, button, [role="combobox"]):not(:disabled, [aria-disabled="true"])');
    if (field) {
        event.preventDefault();
        field.focus();
    }
}
</script>

<template>
    <DialogRoot v-model:open="open">
        <DialogPortal>
            <DialogOverlay class="modal">
                <DialogContent class="modal__panel" :aria-describedby="undefined" @open-auto-focus="focusFirstField" @escape-key-down="guard" @interact-outside="guard" @close-auto-focus="emit('closeAutoFocus', $event)">
                    <header class="modal__header">
                        <DialogTitle class="modal__title">{{ title }}</DialogTitle>
                        <DialogClose class="modal__close" :aria-disabled="locked || undefined" @click.capture="ignoreWhenUnavailable" :aria-label="t('common.close')"><X size="1.125rem" aria-hidden="true" /></DialogClose>
                    </header>
                    <div class="modal__body"><slot /></div>
                </DialogContent>
            </DialogOverlay>
        </DialogPortal>
    </DialogRoot>
</template>
