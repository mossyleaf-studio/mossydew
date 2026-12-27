import { useApi } from './useApi.js';
import { useBulkApply } from './useBulkApply.js';
import { useTaskActions } from './useTaskActions.js';
import { movePayload } from '../tasks/bulk.js';
import { accepts, unchanged } from '../tasks/dropZones.js';

export function useZoneDrop() {
    const api = useApi();
    const actions = useTaskActions();

    const bulk = useBulkApply();

    return async function dropOnZone({ task, tasks, selection }, zone) {
        if (selection) return bulk.assign(zone, tasks);
        if (!accepts(task, zone) || unchanged(task, zone)) return;
        const done = zone.kind === 'quadrant' ? await actions.classify(task, zone.value) : await actions.edit(task, movePayload(task, zone.value));
        if (done === null) api.refreshAll();
    };
}
