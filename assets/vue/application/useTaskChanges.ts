import { useI18n } from 'vue-i18n';
import type { Quadrant, Task } from '../domain/tasks/task.ts';
import { addSubtask, classifyTask, createTask, deleteTask, editTask, estimateTask, moveUnder, reorderQuadrant } from '../infrastructure/api/tasks.ts';
import { attempt } from './attempt.ts';
import { useSubtaskQuestion } from './useSubtaskQuestion.ts';
import { useToast } from './useToast.ts';

export function useTaskChanges() {
    const toast = useToast();
    const question = useSubtaskQuestion();
    const { t } = useI18n();

    return {
        create: (payload: object) => attempt(() => createTask(payload)),
        edit: (task: Pick<Task, 'id'>, payload: object) => attempt(() => editTask(task, payload)),
        estimate: (task: Pick<Task, 'id'>, minutes: number | null) => attempt(() => estimateTask(task, minutes)),
        async classify(task: Pick<Task, 'id' | 'title' | 'quadrant' | 'done' | 'subtasksDone' | 'subtaskCount'>, quadrant: Quadrant | null) {
            const withSubtasks = await question.ask([task], quadrant);
            if (withSubtasks === null) return null;
            return attempt(() => classifyTask(task, quadrant, withSubtasks));
        },
        reorder: (quadrant: Quadrant, ids: string[], withSubtasks = false) => attempt(() => reorderQuadrant(quadrant, ids, withSubtasks).then(() => true)),
        addSubtask: (parent: Pick<Task, 'id'>, title: string) => attempt(() => addSubtask(parent, title)),
        nest: (task: Pick<Task, 'id'>, parent: Pick<Task, 'id'>) => attempt(() => moveUnder(task, parent.id)),
        promote: (task: Pick<Task, 'id' | 'title'>) => attempt(() => moveUnder(task, null).then((moved) => {
            toast.success(t('tasks.subtasks.promoted', { title: task.title }));
            return moved;
        })),
        remove: async (task: Pick<Task, 'id' | 'title'>) => (await attempt(() => deleteTask(task).then(() => {
            toast.success(t('tasks.deleted', { title: task.title }));
            return true;
        }))) === true,
    };
}
