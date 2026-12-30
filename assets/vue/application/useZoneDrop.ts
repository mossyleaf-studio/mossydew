import { useApi } from '../infrastructure/useApi.ts';
import { useBulkApply } from './useBulkApply.ts';
import { useTaskActions } from './useTaskActions.ts';
import { movePayload } from '../domain/tasks/bulk.ts';
import { accepts, unchanged, type Zone } from '../domain/tasks/dropZones.ts';
import type { Quadrant, Task } from '../domain/tasks/task.ts';

export function useZoneDrop() {
    const api = useApi();
    const actions = useTaskActions();

    const bulk = useBulkApply();

    return async function dropOnZone({ task, tasks, selection }: { task: Task; tasks: Task[]; selection: boolean }, zone: Zone) {
        if (selection) return bulk.assign(zone, tasks);
        if (!accepts(task, zone) || unchanged(task, zone)) return;
        const done = zone.kind === 'quadrant' ? await actions.classify(task, zone.value as Quadrant | null) : await actions.edit(task, movePayload(task, zone.value));
        if (done === null) api.refreshAll();
    };
}
