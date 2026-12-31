import { ref } from 'vue';
import { useToast } from './useToast.ts';
import { describeError } from './describeError.ts';
import { importSuperProductivity } from '../infrastructure/api/settings.ts';
import { IMPORT_LIMIT_MIB, readBackup, tooLarge } from '../domain/settings/backup.ts';
import { t } from '../i18n/index.ts';

export function useBackupImport() {
    const toast = useToast();
    const importing = ref(false);

    async function importBackup(file: File) {
        importing.value = true;
        try {
            const backup = readBackup(await file.text());
            if (!backup) {
                toast.error(t('settings.import.notJson'));
            } else if (tooLarge(backup)) {
                toast.error(t('settings.import.tooLarge', { limit: IMPORT_LIMIT_MIB }));
            } else {
                const report = await importSuperProductivity(backup);
                toast.success(t('settings.import.done', { ...report }));
            }
        } catch (error) {
            toast.error(describeError(error));
        } finally {
            importing.value = false;
        }
    }

    return { importing, importBackup };
}
