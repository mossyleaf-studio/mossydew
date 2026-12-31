import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { undoMoves } from './undoMoves.ts';
import { useTaskPlanning } from './useTaskPlanning.ts';
import { useToast } from './useToast.ts';

const running = ref(false);

export function useWrapUp() {
    const toast = useToast();
    const { t } = useI18n();
    const planning = useTaskPlanning();

    return {
        running,
        async run(due: number) {
            if (running.value) return null;
            running.value = true;
            const result = await planning.wrapUpDay();
            running.value = false;
            if (result === null) return 'failed';
            if (!result.ids.length) {
                toast.info(t('today.wrapUp.nothing'));
                return null;
            }
            const message = [t('today.wrapUp.done', result.ids.length), due && t('today.wrapUp.stayed', due)].filter(Boolean).join(' ');
            toast.success(message, { label: t('ui.toast.undo'), run: () => undoMoves(result.ids.map((id) => ({ id, plannedOn: result.date })), running) });
            return 'moved';
        },
    };
}
