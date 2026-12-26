<script setup>
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import ConfirmButton from '../ui/ConfirmButton.vue';
import FormField from '../ui/FormField.vue';
import { useApi } from '../../composables/useApi.js';
import { useToast } from '../../composables/useToast.js';
import { intlLocale } from '../../i18n/locale.js';

const URL = '/api/tokens';

const { t } = useI18n();
const api = useApi();
const toast = useToast();
const tokens = ref(null);
const created = ref(null);
const name = ref('');
const error = ref(null);
const saving = ref(false);
const moment = new Intl.DateTimeFormat(intlLocale(), { dateStyle: 'medium' });
const lastUse = new Intl.DateTimeFormat(intlLocale(), { dateStyle: 'medium', timeStyle: 'short' });

api.load(URL, tokens).catch(() => {});

async function create() {
    if (saving.value) return;
    saving.value = true;
    error.value = null;
    const sent = name.value;
    try {
        created.value = await api.post(URL, { name: sent });
        if (name.value === sent) name.value = '';
        await api.load(URL, tokens);
    } catch (failure) {
        error.value = failure.fieldErrors?.name ?? failure.message;
    } finally {
        saving.value = false;
    }
}

async function revoke(token) {
    try {
        await api.del(`${URL}/${token.id}`);
        if (created.value?.apiToken.id === token.id) created.value = null;
        await api.load(URL, tokens);
        toast.success(t('settings.api.revoked', { name: token.name }));
    } catch (failure) {
        toast.error(failure.message);
    }
}

async function copy(value) {
    await navigator.clipboard.writeText(value);
    toast.success(t('settings.api.copied'));
}
</script>

<template>
    <div class="api-tokens">
        <p class="api-tokens__intro">{{ t('settings.api.intro') }}</p>
        <ul v-if="tokens?.length" class="api-tokens__list">
            <li v-for="token in tokens" :key="token.id" class="api-tokens__item">
                <span class="api-tokens__name">{{ token.name }}</span>
                <span class="api-tokens__since">{{ t('settings.api.since', { moment: moment.format(new Date(token.createdAt)) }) }}</span>
                <span class="api-tokens__used">{{ token.lastUsedAt ? t('settings.api.lastUsed', { moment: lastUse.format(new Date(token.lastUsedAt)) }) : t('settings.api.neverUsed') }}</span>
                <ConfirmButton :label="t('settings.api.revoke')" :title="t('settings.api.revokeTitle', { name: token.name })" :message="t('settings.api.revokeMessage', { name: token.name })" :confirm-label="t('settings.api.revoke')" variant="secondary" @confirm="revoke(token)" />
            </li>
        </ul>
        <div v-if="created" class="api-tokens__secret">
            <span class="api-tokens__since">{{ t('settings.api.token', { name: created.apiToken.name }) }}</span>
            <code>{{ created.token }}</code>
            <BaseButton variant="secondary" @click="copy(created.token)">{{ t('settings.api.copy') }}</BaseButton>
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
