<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import BaseButton from './BaseButton.vue';
import EmptyState from './EmptyState.vue';

defineProps<{
    title: string;
    hint: string | null;
    loading: boolean;
    retryLabel?: string | undefined;
}>();

defineEmits<{ retry: [] }>();

const { t } = useI18n();
</script>

<template>
    <div role="alert">
        <EmptyState :title="title" :hint="hint">
            <BaseButton :loading="loading" @click="$emit('retry')">{{ retryLabel ?? t('common.retry') }}</BaseButton>
            <slot />
        </EmptyState>
    </div>
</template>
