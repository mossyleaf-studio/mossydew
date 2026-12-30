import { computed, ref, watch, type Ref } from 'vue';
import { useApi } from '../infrastructure/useApi.ts';
import { sectionLoads, useRequest } from './useLoad.ts';
import { SWAP_COUNT } from '../domain/tasks/nextUp.ts';
import { queueToSort } from './useSortQueue.ts';
import { pendingDeletes } from '../infrastructure/pendingDeletes.ts';
import { pickQueue } from '../domain/tasks/todayPick.ts';
import type { Task } from '../domain/tasks/task.ts';

export function useTodayPick(clear: Readonly<Ref<boolean>>, date: Readonly<Ref<string | undefined>>) {
    const api = useApi();
    const tasks = ref<Task[] | null>(null);
    const skipped = ref<string[]>([]);
    const load = useRequest(() => api.load('/api/matrix', tasks), () => tasks.value !== null, sectionLoads);
    watch(clear, (on) => {
        if (on && tasks.value === null) void load.retry();
    }, { immediate: true });
    return {
        load,
        ready: computed(() => tasks.value !== null || load.failure !== null),
        candidate: computed(() => (clear.value && tasks.value && date.value && skipped.value.length < SWAP_COUNT ? pickQueue(tasks.value, date.value, pendingDeletes).find((task) => !skipped.value.includes(task.id)) ?? null : null)),
        sortable: computed(() => Boolean(tasks.value && queueToSort(tasks.value.filter((task) => task.projectId === null)).length)),
        skip: (id: string) => {
            skipped.value = [...skipped.value, id];
        },
    };
}
