<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import SectionFailure from '../ui/SectionFailure.vue';
import BaseButton from '../ui/BaseButton.vue';
import ConfirmButton from '../ui/ConfirmButton.vue';
import FormField from '../ui/FormField.vue';
import { useClipboard } from '../../composables/useClipboard.ts';
import { useApiTokens } from '../../../application/useApiTokens.ts';
import { useDates } from '../../../application/useDates.ts';

const { t } = useI18n();
const dates = useDates();
const { copy } = useClipboard();
const { tokens, list, created, name, error, saving, create, revoke } = useApiTokens();
</script>

<template>
    <div class="api-tokens">
        <p class="api-tokens__intro">{{ t('settings.api.intro') }}</p>
        <SectionFailure :load="list" :title="t('settings.api.failed')" />
        <ul v-if="tokens?.length" class="api-tokens__list">
            <li v-for="token in tokens" :key="token.id" class="api-tokens__item">
                <span class="api-tokens__name">{{ token.name }}</span>
                <span class="api-tokens__since">{{ t('settings.api.since', { moment: dates.date(token.createdAt) }) }}</span>
                <span class="api-tokens__used">{{ token.lastUsedAt ? t('settings.api.lastUsed', { moment: dates.dateTime(token.lastUsedAt) }) : t('settings.api.neverUsed') }}</span>
                <ConfirmButton :label="t('settings.api.revoke')" :title="t('settings.api.revokeTitle', { name: token.name })" :consequence="t('settings.api.revokeConsequence', { name: token.name })" :message="t('settings.api.revokeMessage')" :confirm-label="t('settings.api.revokeConfirm')" variant="secondary" @confirm="revoke(token)" />
            </li>
        </ul>
        <div v-if="created" class="api-tokens__secret">
            <span class="api-tokens__since">{{ t('settings.api.token', { name: created.apiToken.name }) }}</span>
            <code>{{ created.token }}</code>
            <BaseButton variant="secondary" @click="copy(created.token, t('settings.api.copied'))">{{ t('settings.api.copy') }}</BaseButton>
            <span class="api-tokens__since">{{ t('settings.api.once') }}</span>
        </div>
        <form class="api-tokens__form" @submit.prevent="create">
            <FormField :label="t('settings.api.name')" :error="error">
                <input v-model="name" type="text" maxlength="60" required>
            </FormField>
            <BaseButton type="submit" variant="secondary" :loading="saving">{{ t('settings.api.create') }}</BaseButton>
        </form>
    </div>
</template>

<style scoped>
.api-tokens { display: flex; flex-direction: column; gap: var(--space-3); max-width: 36rem; }
.api-tokens__intro { color: var(--color-muted); font-size: var(--font-size-md); }
.api-tokens__list { display: flex; flex-direction: column; gap: var(--space-4); margin: 0; padding: 0; list-style: none; }
.api-tokens__item { display: flex; flex-wrap: wrap; align-items: center; column-gap: var(--space-3); }
.api-tokens__name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.api-tokens__since, .api-tokens__used { color: var(--color-muted); font-size: var(--font-size-sm); }
.api-tokens__used { order: 1; flex-basis: 100%; }
.api-tokens__secret { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); padding: var(--space-3); border: 1px solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); }
.api-tokens__secret > * { min-width: 0; overflow-wrap: anywhere; }
.api-tokens__secret code { font-size: var(--font-size-sm); }
.api-tokens__form { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--space-3); }
</style>
