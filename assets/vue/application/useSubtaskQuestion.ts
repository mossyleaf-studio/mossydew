import { reactive } from 'vue';
import { parentsMoving } from '../domain/tasks/subtasks.ts';
import type { Task } from '../domain/tasks/task.ts';

type Parent = Pick<Task, 'title' | 'quadrant' | 'done' | 'subtasksDone' | 'subtaskCount'>;

interface Question {
    parents: Parent[];
    resolve: ((withSubtasks: boolean | null) => void) | null;
}

const state = reactive<Question>({ parents: [], resolve: null });

function answer(withSubtasks: boolean | null) {
    state.resolve?.(withSubtasks);
    state.parents = [];
    state.resolve = null;
}

function ask(tasks: readonly Parent[], quadrant: Task['quadrant']): Promise<boolean | null> {
    const parents = parentsMoving(tasks, quadrant);
    if (parents.length === 0) return Promise.resolve(false);
    answer(null);
    return new Promise((resolve) => {
        state.parents = parents;
        state.resolve = resolve;
    });
}

export function useSubtaskQuestion() {
    return { state, ask, answer };
}
