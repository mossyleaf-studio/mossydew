import { QUADRANTS } from './quadrants.ts';
import type { Task } from './task.ts';

export interface Zone {
    kind: 'quadrant' | 'project';
    value: string | null;
}

export const quadrantZones = [...QUADRANTS.map(({ value }) => value), null].map((value): Zone => ({ kind: 'quadrant', value }));

export const projectZones = (projects: readonly { id: string }[]) => [...projects.map(({ id }) => id), null].map((value): Zone => ({ kind: 'project', value }));

export const accepts = (task: Partial<Pick<Task, 'parentId'>>, zone: Zone) => zone.kind === 'quadrant' || !task.parentId;

export const acceptsAny = (tasks: readonly Partial<Pick<Task, 'parentId'>>[], zone: Zone) => tasks.some((task) => accepts(task, zone));

export const unchanged = (task: Pick<Task, 'quadrant' | 'projectId'>, zone: Zone) => (zone.kind === 'quadrant' ? task.quadrant : task.projectId) === zone.value;

export const zoneKey = (zone: Zone) => `${zone.kind}:${zone.value ?? ''}`;

export function zoneOfKey(key: string): Zone {
    const [kind, value] = key.split(':') as [Zone['kind'], string?];
    return { kind, value: value || null };
}
