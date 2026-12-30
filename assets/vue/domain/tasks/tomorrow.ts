import type { Task } from './task.ts';

export const tomorrowBlock = <T extends Pick<Task, 'id'>, L extends Pick<Task, 'id' | 'parentId' | 'done'>>(task: T, listed: readonly L[]) => [task, ...listed.filter((each) => each.parentId === task.id && !each.done)];

export const undoPlan = ({ plannedOn }: Pick<Task, 'plannedOn'>) => (plannedOn ? { when: 'date', date: plannedOn } : { when: 'none', date: null });
