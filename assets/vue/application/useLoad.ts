import { computed, getCurrentScope, onScopeDispose, reactive, ref, shallowReactive, type Ref } from 'vue';
import { describeError } from './describeError.ts';

export interface Load {
    readonly failure: string | null;
    readonly loading: boolean;
    retry: () => Promise<void>;
    reset: () => void;
}

export const pageLoads = shallowReactive(new Set<Load>());
export const sectionLoads = shallowReactive(new Set<Load>());
export const sharedLoads = shallowReactive(new Set<Load>());

export const sharedFailed = computed(() => [...sharedLoads].some((load) => load.failure !== null));

export function failedLoads(): Load[] {
    const failed = (loads: Set<Load>) => [...loads].filter((load) => load.failure !== null);
    const shared = failed(sharedLoads);
    return shared.length ? [...shared, ...failed(pageLoads), ...failed(sectionLoads)] : failed(pageLoads);
}

function createLoad(run: () => unknown, known: () => boolean): Load {
    const error = ref<string | null>(null);
    const loading = ref(false);
    const scope = getCurrentScope();
    let latest = 0;
    return reactive({
        failure: computed(() => (known() ? null : error.value)),
        loading,
        reset() {
            latest += 1;
            error.value = null;
            loading.value = false;
        },
        async retry() {
            const mine = ++latest;
            loading.value = true;
            try {
                await (scope?.active ? scope.run(run) : run());
                if (mine === latest) error.value = null;
            } catch (failed) {
                if (mine === latest) error.value = describeError(failed);
            } finally {
                if (mine === latest) loading.value = false;
            }
        },
    });
}

export function useRequest(run: () => unknown, known: () => boolean, loads = pageLoads) {
    const load = createLoad(run, known);
    loads.add(load);
    onScopeDispose(() => loads.delete(load));
    return load;
}

type Endpoint<T> = (target: Ref<T | null>) => Promise<unknown>;

export function useLoad<T>(source: Endpoint<T>, target: Ref<T | null>, loads = pageLoads) {
    const load = useRequest(() => source(target), () => target.value !== null, loads);
    void load.retry();
    return load;
}

export function sharedLoad<T>(source: Endpoint<T>, target: Ref<T | null>) {
    const load = createLoad(() => source(target), () => target.value !== null);
    sharedLoads.add(load);
    return load;
}
