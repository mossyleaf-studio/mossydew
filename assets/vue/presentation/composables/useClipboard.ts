import { useI18n } from 'vue-i18n';
import { useToast } from '../../application/useToast.ts';

export function useClipboard() {
    const { t } = useI18n();
    const toast = useToast();

    async function copy(text: string, successMessage: string) {
        try {
            await navigator.clipboard.writeText(text);
            toast.success(successMessage);
        } catch {
            toast.error(t('common.copyFailed'));
        }
    }

    return { copy };
}
