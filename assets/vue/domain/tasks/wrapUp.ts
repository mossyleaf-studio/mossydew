import type { Task } from './task.ts';

export function wrapUp<T extends Pick<Task, 'id' | 'done' | 'dueOn' | 'plannedOn'>>(tasks: readonly T[], date: string, held: ReadonlySet<string> = new Set()) {
    const open = tasks.filter((task) => !task.done && !held.has(task.id));
    const isDue = (task: T) => !!task.dueOn && task.dueOn <= date;

    return { move: open.filter((task) => task.plannedOn === date && !isDue(task)), due: open.filter(isDue).length };
}

export const isEvening = (now: Date | number, zone: string | undefined) => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: zone }).format(now)) >= 17;
