import { computed, effectScope, onScopeDispose, ref, watch, type EffectScope, type Ref } from 'vue';
import { useApi } from './useApi.ts';
import { SWAP_COUNT } from '../tasks/nextUp.ts';
import { sortQueue } from '../tasks/sortQueue.ts';
import { pickQueue } from '../tasks/todayPick.ts';
import type { Task } from '../tasks/task.ts';

export function useTodayPick(clear: Readonly<Ref<boolean>>, date: Readonly<Ref<string | undefined>>) {
    const api = useApi();
    const tasks = ref<Task[] | null>(null);
    const failed = ref(false);
    const skipped = ref<string[]>([]);
    let scope: EffectScope | null = null;
    const stop = () => {
        scope?.stop();
        scope = null;
    };
    watch(clear, (on) => {
        if (!on || scope) return;
        failed.value = false;
        scope = effectScope();
        scope.run(() => api.load('/api/matrix', tasks))?.catch(() => {
            failed.value = true;
            stop();
        });
    }, { immediate: true });
    onScopeDispose(stop);
    return {
        ready: computed(() => tasks.value !== null || failed.value),
        candidate: computed(() => (clear.value && tasks.value && date.value && skipped.value.length < SWAP_COUNT ? pickQueue(tasks.value, date.value).find((task) => !skipped.value.includes(task.id)) ?? null : null)),
        sortable: computed(() => Boolean(tasks.value && sortQueue(tasks.value.filter((task) => task.projectId === null)).length)),
        skip: (id: string) => {
            skipped.value = [...skipped.value, id];
        },
    };
}
