import { describe, expect, it } from 'vitest';
import { accepts, acceptsAny, projectZones, quadrantZones, unchanged, zoneKey, zoneOfKey, type Zone } from './dropZones.ts';
import type { Task } from './task.ts';

describe('drop zones', () => {
    it('lists the four quadrants in order, then no quadrant', () => {
        expect(quadrantZones.map((zone) => zone.value)).toEqual(['do_first', 'schedule', 'delegate', 'eliminate', null]);
    });

    it('lists the projects in their order, then no project', () => {
        const zones = projectZones([{ id: 'b' }, { id: 'a' }]);

        expect(zones.map((zone) => zone.value)).toEqual(['b', 'a', null]);
        expect(zones.every((zone) => zone.kind === 'project')).toBe(true);
    });

    it('refuses a subtask on a project zone only', () => {
        const subtask = { parentId: 'p' };

        expect(accepts(subtask, { kind: 'project', value: 'a' })).toBe(false);
        expect(accepts(subtask, { kind: 'project', value: null })).toBe(false);
        expect(accepts(subtask, { kind: 'quadrant', value: 'schedule' })).toBe(true);
        expect(accepts({ parentId: null }, { kind: 'project', value: 'a' })).toBe(true);
    });

    it('spots the value the task already has', () => {
        const task: Pick<Task, 'quadrant' | 'projectId'> = { quadrant: 'schedule', projectId: 'a' };

        expect(unchanged(task, { kind: 'quadrant', value: 'schedule' })).toBe(true);
        expect(unchanged(task, { kind: 'quadrant', value: null })).toBe(false);
        expect(unchanged(task, { kind: 'project', value: 'a' })).toBe(true);
        expect(unchanged(task, { kind: 'project', value: null })).toBe(false);
        expect(unchanged({ quadrant: null, projectId: null }, { kind: 'quadrant', value: null })).toBe(true);
        expect(unchanged({ quadrant: null, projectId: null }, { kind: 'project', value: null })).toBe(true);
    });

    it('round-trips a zone through its key', () => {
        const zones: Zone[] = [{ kind: 'quadrant', value: 'schedule' }, { kind: 'quadrant', value: null }, { kind: 'project', value: '01ABC' }, { kind: 'project', value: null }];
        for (const zone of zones) {
            expect(zoneOfKey(zoneKey(zone))).toEqual(zone);
        }
    });
});

describe('acceptsAny', () => {
    it('refuses a project zone for a selection of subtasks only', () => {
        const project: Zone = { kind: 'project', value: 'a' };
        expect(acceptsAny([{ parentId: 'p' }], project)).toBe(false);
        expect(acceptsAny([{ parentId: 'p' }, {}], project)).toBe(true);
        expect(acceptsAny([{ parentId: 'p' }], { kind: 'quadrant', value: null })).toBe(true);
    });
});
