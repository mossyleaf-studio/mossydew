import { computed, onScopeDispose, reactive, ref, watch } from 'vue';
import { FIRST_DAY, LAST_DAY } from '../domain/tasks/days.ts';
import type { Task } from '../domain/tasks/task.ts';
import { groupByDay } from '../domain/tasks/upcoming.ts';
import type { UpcomingView } from '../domain/tasks/views.ts';
import { loadUpcoming } from '../infrastructure/api/taskLists.ts';
import { ApiError } from '../infrastructure/useApi.ts';
import { describeError } from './describeError.ts';
import { sectionLoads } from './useLoad.ts';
import { useTaskPlanning } from './useTaskPlanning.ts';

const isAllowedDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= FIRST_DAY && day <= LAST_DAY;

export function useUpcoming(from: () => string | null) {
    const planning = useTaskPlanning();
    const view = ref<UpcomingView | null>(null);
    const columns = ref<{ day: string; tasks: Task[] }[]>([]);
    const refusal = ref<string | null>(null);
    const failure = ref<string | null>(null);
    const loading = ref(false);

    const asked = computed(() => {
        const day = from();
        if (!day) return view.value?.today;
        return isAllowedDay(day) ? day : view.value?.days[0];
    });

    const shown = computed(() => view.value && view.value.days[0] === (from() ?? view.value.today));

    function load() {
        const day = from();
        loading.value = true;
        loadUpcoming(view, day).catch((error) => {
            if (day !== from()) return;
            if (!(error instanceof ApiError && error.status === 422)) {
                failure.value = describeError(error);
                return;
            }
            view.value = null;
            failure.value = null;
            refusal.value = describeError(error);
        }).finally(() => {
            if (day === from()) loading.value = false;
        });
    }

    const week = reactive({ failure, loading, retry: async () => load(), reset: () => {} });
    sectionLoads.add(week);
    onScopeDispose(() => sectionLoads.delete(week));

    watch(from, () => {
        refusal.value = null;
        failure.value = null;
        load();
    }, { immediate: true });

    function rebuild() {
        if (view.value) columns.value = groupByDay(view.value.days, view.value.tasks);
    }

    watch(view, rebuild, { immediate: true });

    const find = (id: string | undefined) => view.value?.tasks.find((candidate) => candidate.id === id);

    async function plan(task: Task, day: string) {
        if (await planning.plan(task, 'date', day) === null) rebuild();
    }

    return { view, columns, refusal, week, asked, shown, find, rebuild, plan };
}
