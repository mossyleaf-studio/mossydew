<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import BaseButton from '../components/ui/BaseButton.vue';
import EmptyState from '../components/ui/EmptyState.vue';

defineOptions({ inheritAttrs: false });

const { t } = useI18n();
const router = useRouter();
const retry = () => window.location.reload();
</script>

<template>
    <div class="page" role="alert">
        <EmptyState :title="t('loadFailed.title')" :hint="t('common.unreachable')">
            <BaseButton variant="secondary" @click="retry">{{ t('loadFailed.retry') }}</BaseButton>
            <BaseButton @click="router.push('/')">{{ t('loadFailed.back') }}</BaseButton>
        </EmptyState>
    </div>
</template>
