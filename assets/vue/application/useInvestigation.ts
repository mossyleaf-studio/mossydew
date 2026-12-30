import { computed, ref, watch } from 'vue';
import { accuseSuspect, loadMystery, openInvestigation } from '../infrastructure/api/mysteries.ts';
import { useCaseNotes } from './useCaseNotes.ts';
import { useLoad } from './useLoad.ts';
import { useToast } from './useToast.ts';
import { t } from '../i18n/index.ts';
import type { Mystery } from '../domain/mysteries/investigation.ts';

export function useInvestigation() {
    const toast = useToast();
    const mystery = ref<Mystery | null>(null);
    useLoad(loadMystery, mystery);

    const investigation = computed(() => mystery.value?.investigation ?? null);
    const { notes, mark, clearCrosses, settle } = useCaseNotes(investigation);

    const murderer = ref<number | null>(null);
    const opening = ref(false);
    const accusing = ref(false);

    watch(() => investigation.value?.id, () => {
        murderer.value = null;
    });

    async function openCase() {
        opening.value = true;
        await toast.attempt(openInvestigation);
        opening.value = false;
    }

    async function accuse() {
        const id = investigation.value?.id;
        if (!id) return;
        accusing.value = true;
        await settle();
        const chosen = murderer.value;
        const placements = notes.value?.placements;
        if (chosen !== null && placements) {
            await toast.attempt(
                () => accuseSuspect(id, placements, chosen),
                t('mysteries.accusation.solved', { name: investigation.value?.people[chosen] }),
            );
        }
        accusing.value = false;
    }

    return { mystery, investigation, notes, mark, clearCrosses, murderer, opening, openCase, accusing, accuse };
}
