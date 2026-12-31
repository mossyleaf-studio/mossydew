import { ref } from 'vue';
import { sectionLoads, useLoad } from './useLoad.ts';
import { useToast } from './useToast.ts';
import { describeError, fieldErrors } from './describeError.ts';
import { createToken, loadTokens, revokeToken } from '../infrastructure/api/settings.ts';
import { t } from '../i18n/index.ts';
import type { ApiToken, CreatedApiToken } from '../domain/settings/apiToken.ts';

export function useApiTokens() {
    const toast = useToast();
    const tokens = ref<ApiToken[] | null>(null);
    const created = ref<CreatedApiToken | null>(null);
    const name = ref('');
    const error = ref<string | null>(null);
    const saving = ref(false);
    const list = useLoad(loadTokens, tokens, sectionLoads);

    async function create() {
        if (saving.value) return;
        saving.value = true;
        error.value = null;
        const sent = name.value;
        try {
            created.value = await createToken(sent);
            if (name.value === sent) name.value = '';
            await loadTokens(tokens);
        } catch (failure) {
            error.value = fieldErrors(failure)?.['name'] ?? describeError(failure);
        } finally {
            saving.value = false;
        }
    }

    async function revoke(token: ApiToken) {
        try {
            await revokeToken(token.id);
            if (created.value?.apiToken.id === token.id) created.value = null;
            await loadTokens(tokens);
            toast.success(t('settings.api.revoked', { name: token.name }));
        } catch (failure) {
            toast.error(describeError(failure));
        }
    }

    return { tokens, list, created, name, error, saving, create, revoke };
}
