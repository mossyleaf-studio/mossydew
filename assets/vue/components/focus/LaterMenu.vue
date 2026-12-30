<script setup lang="ts">
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { ChevronDown } from '../../icons.ts';
import BaseButton from '../ui/BaseButton.vue';
import { menuKeydown } from '../../composables/menuKeydown.ts';

defineProps<{
    disabled: boolean;
    loading: boolean;
}>();

const emit = defineEmits<{ later: [when: 'tomorrow' | 'next_week' | 'none'] }>();

const { t } = useI18n();
</script>

<template>
    <DropdownMenuRoot :modal="false">
        <DropdownMenuTrigger as-child :disabled="disabled">
            <BaseButton variant="secondary" :loading="loading">{{ t('focus.notNow') }}<ChevronDown size="1rem" aria-hidden="true" /></BaseButton>
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
            <DropdownMenuContent class="popover popover--bounded focus__menu" :side-offset="4" :collision-padding="8" prioritize-position align="center" @keydown="menuKeydown">
                <DropdownMenuItem class="popover__item" @select="emit('later', 'tomorrow')">{{ t('tasks.plan.tomorrow') }}</DropdownMenuItem>
                <DropdownMenuItem class="popover__item" @select="emit('later', 'next_week')">{{ t('tasks.plan.next_week') }}</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenuPortal>
    </DropdownMenuRoot>
</template>

<style>
.focus__menu .popover__item { min-height: 2.75rem; }
</style>
