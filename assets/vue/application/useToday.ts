import { computed, ref, watch, type Ref } from 'vue';
import { calmToday } from '../domain/tasks/calmToday.ts';
import { entryFor, shownEntry, swapTo } from '../domain/tasks/nextUp.ts';
import type { Task } from '../domain/tasks/task.ts';
import type { TodayView } from '../domain/tasks/views.ts';
import { loadToday } from '../infrastructure/api/tasks.ts';
import { adhdMode } from './useAdhdMode.ts';
import { useLoad } from './useLoad.ts';
import { readPick, savePick } from './useNextPick.ts';
import { useRunningTask } from './useRunningTask.ts';

export function useToday(now: Readonly<Ref<number>>) {
    const view = ref<TodayView | null>(null);
    useLoad(loadToday, view);

    const calm = computed(() => adhdMode.value && Array.isArray(view.value?.next));
    const shownId = ref<string | null>(null);
    const lowEnergy = ref(false);
    watch(() => view.value?.lowEnergy, (on, before) => {
        lowEnergy.value = on === true;
        if (before !== undefined && view.value) savePick(view.value.date, null);
        shownId.value = before === undefined && view.value ? readPick(view.value.date) : null;
    }, { immediate: true });
    const entry = computed(() => (calm.value && view.value?.next ? shownEntry(view.value.next, shownId.value) : null));
    watch(entry, (shown) => { shownId.value = shown?.task.id ?? null; }, { immediate: true });

    const running = useRunningTask(view, calm, now);
    const card = computed(() => (running.value ? { task: running.value.task } : entry.value));
    const calmList = computed(() => (calm.value && view.value ? calmToday(view.value.today, card.value?.task ?? null, view.value.date) : null));

    function show(id: string | null) {
        shownId.value = id;
        if (view.value) savePick(view.value.date, id);
    }

    const nextFor = (task: Task) => (view.value?.next ? entryFor(view.value.next, task) : null);

    return {
        view,
        calm,
        lowEnergy,
        entry,
        running,
        card,
        calmList,
        swap() {
            if (view.value?.next) show(swapTo(view.value.next, entry.value?.task.id));
        },
        choose(task: Task) {
            const found = nextFor(task);
            if (found) show(found.task.id);
            return found !== null;
        },
        pickable(task: Task) {
            const found = nextFor(task);
            return !running.value && found !== null && found.task.id !== entry.value?.task.id;
        },
    };
}
