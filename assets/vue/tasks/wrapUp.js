export function wrapUp(tasks, date, held = new Set()) {
    const open = tasks.filter((task) => !task.done && !held.has(task.id));
    const isDue = (task) => Boolean(task.dueOn) && task.dueOn <= date;

    return { move: open.filter((task) => task.plannedOn === date && !isDue(task)), due: open.filter(isDue).length };
}

export const isEvening = (now, zone) => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: zone }).format(now)) >= 17;
