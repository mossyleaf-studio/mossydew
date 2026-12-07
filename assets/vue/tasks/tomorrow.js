export const tomorrowBlock = (task, listed) => [task, ...listed.filter((each) => each.parentId === task.id && !each.done)];

export const undoPlan = ({ plannedOn }) => (plannedOn ? { when: 'date', date: plannedOn } : { when: 'none', date: null });
