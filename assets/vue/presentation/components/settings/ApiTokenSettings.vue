<script setup lang="ts">
import SectionFailure from '../ui/SectionFailure.vue';
import { sectionLoads, useLoad } from '../../../application/useLoad.ts';
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import ConfirmButton from '../ui/ConfirmButton.vue';
import FormField from '../ui/FormField.vue';
import { useApi } from '../../../infrastructure/useApi.ts';
import { useClipboard } from '../../composables/useClipboard.ts';
import { useToast } from '../../../application/useToast.ts';
import { useDates } from '../../../application/useDates.ts';
import { describeError, fieldErrors } from '../../../application/describeError.ts';

const URL = '/api/tokens';

interface Token {
    id: string;
    name: string;
    createdAt: string;
    lastUsedAt: string | null;
}

type Created = { apiToken: Token; token: string };

const { t } = useI18n();
const api = useApi();
const dates = useDates();
const toast = useToast();
const { copy } = useClipboard();
const tokens = ref<Token[] | null>(null);
const created = ref<Created | null>(null);
const name = ref('');
const error = ref<string | null>(null);
const saving = ref(false);

const list = useLoad(URL, tokens, sectionLoads);

async function create() {
    if (saving.value) return;
    saving.value = true;
    error.value = null;
    const sent = name.value;
    try {
        created.value = await api.post<Created>(URL, { name: sent });
        if (name.value === sent) name.value = '';
        await api.load(URL, tokens);
    } catch (failure) {
        error.value = fieldErrors(failure)?.['name'] ?? describeError(failure);
    } finally {
        saving.value = false;
    }
}

async function revoke(token: Token) {
    try {
        await api.del(`${URL}/${token.id}`);
        if (created.value?.apiToken.id === token.id) created.value = null;
        await api.load(URL, tokens);
        toast.success(t('settings.api.revoked', { name: token.name }));
    } catch (failure) {
        toast.error(describeError(failure));
    }
}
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
