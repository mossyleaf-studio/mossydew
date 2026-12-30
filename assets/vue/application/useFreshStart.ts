import type { Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { runEach } from '../domain/tasks/bulk.ts';
import type { Task } from '../domain/tasks/task.ts';
import { planTask } from '../infrastructure/api/tasks.ts';
import { describeError } from './describeError.ts';
import { undoMoves } from './undoMoves.ts';
import { useTaskPlanning } from './useTaskPlanning.ts';
import { useToast } from './useToast.ts';

type Moved = Pick<Task, 'id' | 'plannedOn'>;

export type FreshStart = 'today' | 'spread' | 'unplan';

export function useFreshStart(running: Ref<boolean>) {
    const toast = useToast();
    const { t } = useI18n();
    const planning = useTaskPlanning();

    async function unplan(snapshot: Moved[]) {
        const report = await runEach(snapshot, (task) => planTask(task, { when: 'none', date: null }));
        if (report.failed) toast.error(t('tasks.bulk.partial', { done: report.done, failed: report.failed, error: describeError(report.error) }));
        return report.passed;
    }

    const RUN = {
        today: async (snapshot: Moved[]) => ((await planning.moveOverdueToToday()) === null ? [] : snapshot),
        spread: async (snapshot: Moved[]) => ((await planning.spreadEarlier()) === null ? [] : snapshot),
        unplan,
    };

    return {
        async start(option: FreshStart, tasks: readonly Moved[], started: () => void) {
            if (running.value) return;
            const snapshot = tasks.map(({ id, plannedOn }) => ({ id, plannedOn }));
            started();
            running.value = true;
            const moved = await RUN[option](snapshot);
            running.value = false;
            if (moved.length) toast.success(t(`today.adhd.toast.${option}`, moved.length), { label: t('ui.toast.undo'), run: () => undoMoves(moved, running) });
        },
    };
}
