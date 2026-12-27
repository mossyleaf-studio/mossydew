<script setup>
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { ChevronDown } from '../../icons.js';
import BaseButton from '../ui/BaseButton.vue';
import { showFocused } from '../../composables/showFocused.ts';

defineProps({
    disabled: { type: Boolean, required: true },
    loading: { type: Boolean, required: true },
});

const emit = defineEmits(['later']);

const { t } = useI18n();
</script>

<template>
    <DropdownMenuRoot :modal="false">
        <DropdownMenuTrigger as-child :disabled="disabled">
            <BaseButton variant="secondary" :loading="loading">{{ t('focus.notNow') }}<ChevronDown size="1rem" aria-hidden="true" /></BaseButton>
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
            <DropdownMenuContent class="popover popover--bounded focus__menu" :side-offset="4" :collision-padding="8" prioritize-position align="center" @keydown="showFocused">
                <DropdownMenuItem class="popover__item" @select="emit('later', 'tomorrow')">{{ t('tasks.plan.tomorrow') }}</DropdownMenuItem>
                <DropdownMenuItem class="popover__item" @select="emit('later', 'next_week')">{{ t('tasks.plan.next_week') }}</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenuPortal>
    </DropdownMenuRoot>
</template>

<style>
.focus__menu .popover__item { min-height: 2.75rem; }
</style>
