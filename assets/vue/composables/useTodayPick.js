import { computed, effectScope, onScopeDispose, ref, watch } from 'vue';
import { useApi } from './useApi.js';
import { SWAP_COUNT } from '../tasks/nextUp.js';
import { sortQueue } from '../tasks/sortQueue.js';
import { pickQueue } from '../tasks/todayPick.js';

export function useTodayPick(clear, date) {
    const api = useApi();
    const tasks = ref(null);
    const failed = ref(false);
    const skipped = ref([]);
    let scope = null;
    const stop = () => {
        scope?.stop();
        scope = null;
    };
    watch(clear, (on) => {
        if (!on || scope) return;
        failed.value = false;
        scope = effectScope();
        scope.run(() => api.load('/api/matrix', tasks)).catch(() => {
            failed.value = true;
            stop();
        });
    }, { immediate: true });
    onScopeDispose(stop);
    return {
        ready: computed(() => tasks.value !== null || failed.value),
        candidate: computed(() => (clear.value && tasks.value && skipped.value.length < SWAP_COUNT ? pickQueue(tasks.value, date.value).find((task) => !skipped.value.includes(task.id)) ?? null : null)),
        sortable: computed(() => Boolean(tasks.value && sortQueue(tasks.value.filter((task) => task.projectId === null)).length)),
        skip: (id) => {
            skipped.value = [...skipped.value, id];
        },
    };
}
