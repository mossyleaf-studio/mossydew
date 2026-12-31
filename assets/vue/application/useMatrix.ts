import { ref, watch } from 'vue';
import { sortByRank } from '../domain/tasks/compareTasks.ts';
import { matchesSelection, mergeOrder } from '../domain/tasks/projectFilter.ts';
import type { Quadrant, Task } from '../domain/tasks/task.ts';
import { loadMatrix, reloadMatrix } from '../infrastructure/api/tasks.ts';
import { useLoad } from './useLoad.ts';
import { useSubtaskQuestion } from './useSubtaskQuestion.ts';
import { useTaskChanges } from './useTaskChanges.ts';

export function useMatrix(projects: () => readonly string[]) {
    const changes = useTaskChanges();
    const question = useSubtaskQuestion();
    const tasks = ref<Task[] | null>(null);
    useLoad(loadMatrix, tasks);

    const zones = ref<Record<Quadrant, Task[]>>({ do_first: [], schedule: [], delegate: [], eliminate: [] });
    const unsorted = ref<Task[]>([]);

    const inQuadrant = (quadrant: Quadrant | null) => sortByRank((tasks.value ?? []).filter((task) => task.quadrant === quadrant));

    function layout() {
        if (!tasks.value) return;
        const shown = (quadrant: Quadrant | null) => inQuadrant(quadrant).filter((task) => matchesSelection(task, projects()));
        zones.value = { do_first: shown('do_first'), schedule: shown('schedule'), delegate: shown('delegate'), eliminate: shown('eliminate') };
        unsorted.value = shown(null);
    }

    watch([tasks, projects], layout, { immediate: true });

    const find = (id: string | undefined) => tasks.value?.find((candidate) => candidate.id === id);

    async function arrange(quadrant: Quadrant, movedIn: string | undefined = undefined) {
        const task = find(movedIn);
        const dropped = zones.value[quadrant].map((each) => each.id);
        const withSubtasks = task ? await question.ask([task], quadrant) : false;
        if (withSubtasks === null) {
            layout();
            return;
        }
        const all = inQuadrant(quadrant).map((each) => each.id);
        const shown = new Set(zones.value[quadrant].map((each) => each.id));
        const visible = dropped.filter((id) => id === movedIn || shown.has(id));
        if (await changes.reorder(quadrant, mergeOrder(all, visible), withSubtasks)) return;
        layout();
        await reloadMatrix().catch(() => {});
    }

    async function unsort(id: string | undefined) {
        const task = find(id);
        if (task && await changes.classify(task, null) === null) layout();
    }

    return { tasks, zones, unsorted, arrange, unsort };
}
