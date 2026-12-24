import { QUADRANTS } from './quadrants.js';

export const quadrantZones = [...QUADRANTS.map(({ value }) => value), null].map((value) => ({ kind: 'quadrant', value }));

export const projectZones = (projects) => [...projects.map(({ id }) => id), null].map((value) => ({ kind: 'project', value }));

export const accepts = (task, zone) => zone.kind === 'quadrant' || !task.parentId;

export const acceptsAny = (tasks, zone) => tasks.some((task) => accepts(task, zone));

export const unchanged = (task, zone) => (zone.kind === 'quadrant' ? task.quadrant : task.projectId) === zone.value;

export const zoneKey = (zone) => `${zone.kind}:${zone.value ?? ''}`;

export function zoneOfKey(key) {
    const [kind, value] = key.split(':');
    return { kind, value: value || null };
}
