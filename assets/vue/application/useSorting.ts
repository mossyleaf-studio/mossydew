import { computed, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { movePayload } from '../domain/tasks/bulk.ts';
import { QUADRANTS } from '../domain/tasks/quadrants.ts';
import { putBack, putBehind } from '../domain/tasks/sortQueue.ts';
import type { Task } from '../domain/tasks/task.ts';
import { useDelayedDelete } from './useDelayedDelete.ts';
import { useSortQueue } from './useSortQueue.ts';
import { useTaskChanges } from './useTaskChanges.ts';
import { useTaskPlanning } from './useTaskPlanning.ts';

export function useSorting() {
    const changes = useTaskChanges();
    const planning = useTaskPlanning();
    const deleteLater = useDelayedDelete();
    const { t } = useI18n();
    const queue = useSortQueue();
    const position = ref(0);
    const busy = ref(false);
    const current = computed(() => queue.value?.[position.value] ?? null);

    function follow(moved: { queue: Task[]; position: number }) {
        queue.value = moved.queue;
        position.value = moved.position;
    }

    function write(updated: Task) {
        const index = queue.value?.findIndex((each) => each.id === updated.id) ?? -1;
        if (queue.value && index !== -1) queue.value[index] = updated;
    }

    async function save(request: () => Promise<Task | null>) {
        busy.value = true;
        const updated = await request();
        busy.value = false;
        if (updated) write(updated);
        return updated;
    }

    async function plan(when: string) {
        const task = current.value;
        if (!task) return;
        if (when === 'someday') {
            position.value += 1;
            return;
        }
        busy.value = true;
        const planned = await planning.plan(task, when);
        busy.value = false;
        if (planned !== null && queue.value) follow(putBehind(queue.value, position.value, task.id));
    }

    async function move(projectId: string | null) {
        const task = current.value;
        return task !== null && Boolean(await save(() => changes.edit(task, movePayload(task, projectId))));
    }

    async function classify(quadrant: unknown) {
        const task = current.value;
        if (task) await save(() => changes.classify(task, QUADRANTS.find((known) => known.value === quadrant)?.value ?? null));
    }

    function remove() {
        const task = current.value;
        if (!task) return;
        position.value += 1;
        deleteLater([task], t('tasks.deleted', { title: task.title }), (_done, _failed, error) => error, () => {
            if (queue.value) follow(putBack(queue.value, position.value, task.id));
        });
    }

    const picked = reactive(new Map<string, number | null>());
    let saving = Promise.resolve();
    const shownEstimate = computed(() => (picked.has(current.value?.id ?? '') ? picked.get(current.value?.id ?? '') ?? null : current.value?.estimateMinutes ?? null));

    async function saveEstimate(task: Task, minutes: number | null) {
        if (picked.get(task.id) !== minutes) return;
        const updated = await changes.estimate(task, minutes);
        if (picked.get(task.id) !== minutes) return;
        picked.delete(task.id);
        if (updated) write(updated);
    }

    function estimate(minutes: number | null) {
        const task = current.value;
        if (!task) return;
        picked.set(task.id, minutes);
        saving = saving.then(() => saveEstimate(task, minutes));
    }

    return { queue, position, current, busy, plan, move, classify, remove, shownEstimate, estimate };
}
