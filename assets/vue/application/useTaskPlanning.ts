import { useI18n } from 'vue-i18n';
import { runEach } from '../domain/tasks/bulk.ts';
import type { Task } from '../domain/tasks/task.ts';
import { tomorrowBlock, undoPlan } from '../domain/tasks/tomorrow.ts';
import { planOverdueToday, planTask, spreadEarlierTasks, wrapUpToday } from '../infrastructure/api/tasks.ts';
import { attempt } from './attempt.ts';
import { describeError } from './describeError.ts';
import { settling } from './useTaskCompletion.ts';
import { useToast } from './useToast.ts';

export function useTaskPlanning() {
    const toast = useToast();
    const { t } = useI18n();

    const planEach = <T extends Pick<Task, 'id'>>(tasks: readonly T[], payload: (task: T) => object) => runEach(tasks, (task) => planTask(task, payload(task)));

    async function restore(moved: readonly Pick<Task, 'id' | 'plannedOn'>[]) {
        const { failed, error } = await planEach(moved, undoPlan);
        if (failed) toast.error(describeError(error));
    }

    async function postpone(task: Pick<Task, 'id' | 'title' | 'done' | 'parentId' | 'plannedOn'>, listed: readonly Pick<Task, 'id' | 'parentId' | 'done' | 'plannedOn'>[]) {
        const block = tomorrowBlock(task, listed.filter((each) => !settling.has(each.id))).map(({ id, plannedOn }) => ({ id, plannedOn }));
        const { failed, error, passed } = await planEach(block, () => ({ when: 'tomorrow', date: null }));
        if (failed) toast.error(describeError(error));
        if (passed.length) toast.success(t('today.next.moved', { title: task.title }), { label: t('ui.toast.undo'), run: () => restore(passed) });
        return failed === 0;
    }

    return {
        plan: (task: Pick<Task, 'id'>, when: string, date: string | null = null, withSubtasks = false) => attempt(() => planTask(task, { when, date, withSubtasks })),
        postpone,
        moveOverdueToToday: () => attempt(planOverdueToday),
        spreadEarlier: () => attempt(spreadEarlierTasks),
        wrapUpDay: () => attempt(wrapUpToday),
    };
}
