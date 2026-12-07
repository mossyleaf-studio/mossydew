<script setup>
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import BaseModal from '../ui/BaseModal.vue';

const open = defineModel('open', { type: Boolean, required: true });
const { t } = useI18n();
const LINES = ['next', 'focus', 'dump', 'day', 'guilt'];
</script>

<template>
    <BaseModal v-model:open="open" :title="t('settings.adhdIntro.title')">
        <ul class="adhd-intro__lines" role="list">
            <li v-for="line in LINES" :key="line"><strong>{{ t(`settings.adhdIntro.lines.${line}.lead`) }}</strong> {{ t(`settings.adhdIntro.lines.${line}.text`) }}</li>
        </ul>
        <p class="adhd-intro__footer">{{ t('settings.adhdIntro.footer') }}</p>
        <BaseButton class="adhd-intro__done" @click="open = false">{{ t('settings.adhdIntro.done') }}</BaseButton>
    </BaseModal>
</template>

<style scoped>
.adhd-intro__lines { display: flex; flex-direction: column; gap: var(--space-3); margin: 0; padding: 0; list-style: none; color: var(--color-ink); font-size: var(--font-size-md); }
.adhd-intro__footer { margin: 0; color: var(--color-muted); }
.adhd-intro__done.button { width: 100%; min-height: 2.75rem; }
</style>
