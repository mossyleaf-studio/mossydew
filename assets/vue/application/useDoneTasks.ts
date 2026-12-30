import { computed, effectScope, onScopeDispose, ref, shallowRef, type Ref } from 'vue';
import type { DoneView } from '../domain/tasks/views.ts';
import { loadDone } from '../infrastructure/api/taskLists.ts';
import { describeError } from './describeError.ts';
import { useLoad } from './useLoad.ts';
import { useToast } from './useToast.ts';

export function useDoneTasks() {
    const toast = useToast();
    const scope = effectScope();
    onScopeDispose(() => scope.stop());

    const newest = ref<DoneView | null>(null);
    useLoad(loadDone, newest);
    const windows = shallowRef<Ref<DoneView | null>[]>([newest]);
    const loadingOlder = ref(false);

    const first = computed(() => windows.value[0]?.value ?? null);
    const days = computed(() => windows.value.flatMap((view) => view.value?.days ?? []));
    const older = computed(() => windows.value.at(-1)?.value?.older ?? null);

    async function showOlder() {
        loadingOlder.value = true;
        try {
            const view = ref<DoneView | null>(null);
            await scope.run(() => loadDone(view, older.value));
            windows.value = [...windows.value, view];
        } catch (error) {
            toast.error(describeError(error));
        } finally {
            loadingOlder.value = false;
        }
    }

    return { first, days, older, loadingOlder, showOlder };
}
