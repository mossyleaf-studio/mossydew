import { sortTasks, type Sortable } from './compareTasks.ts';
import { canNest, nestSubtasks, type Nestable } from './subtasks.ts';
import type { Task } from './task.ts';

export const PEEK = 5;

type Listed = Sortable & Partial<Pick<Task, 'parentId' | 'projectId'>> & Pick<Task, 'createdAt'>;

const nullsLast = (a: string | null | undefined, b: string | null | undefined) => {
    if (a === b) return 0;
    if (a === null || a === undefined) return 1;
    if (b === null || b === undefined) return -1;
    return a < b ? -1 : 1;
};

const byDeadline = (a: Listed, b: Listed) => nullsLast(a.dueOn, b.dueOn) || nullsLast(a.createdAt, b.createdAt) || nullsLast(a.id, b.id);

function entry<T extends Listed>({ task, subtasks }: { task: T; subtasks: T[] }) {
    const sorted = [...subtasks].sort(byDeadline);

    return { task, subtasks: sorted, nextDue: task.dueOn ?? sorted[0]?.dueOn ?? null };
}

export function overview<T extends Listed, P extends { id: string }>(tasks: readonly T[], projects: readonly P[]) {
    const byProject = new Map<string | null, ReturnType<typeof entry<T>>[]>();
    nestSubtasks(sortTasks(tasks)).map((row) => entry(row)).forEach((each) => {
        const key = each.task.projectId ?? null;
        byProject.set(key, [...(byProject.get(key) ?? []), each]);
    });
    const known = new Map(projects.map((project) => [project.id, project]));
    const keys = [null, ...projects.map((project) => project.id), ...[...byProject.keys()].filter((key) => key !== null && !known.has(key))];
    const groups = keys.flatMap((key) => {
        const entries = byProject.get(key);

        return entries ? [{ id: key, project: (key === null ? null : known.get(key) ?? null), entries, tasks: entries.length, subtasks: entries.reduce((sum, each) => sum + each.subtasks.length, 0) }] : [];
    });

    return {
        groups,
        tasks: groups.reduce((sum, group) => sum + group.tasks, 0),
        subtasks: groups.reduce((sum, group) => sum + group.subtasks, 0),
    };
}

export function parentChoices<T extends Listed & Nestable, P extends { id: string }>(task: Nestable & Partial<Pick<Task, 'projectId'>>, tasks: readonly T[], projects: readonly P[]) {
    const own = task.projectId ?? null;
    const { groups } = overview(tasks.filter((candidate) => canNest(task, candidate)), projects);

    return [...groups.filter((group) => group.id === own), ...groups.filter((group) => group.id !== own)];
}

export function peek<T>(subtasks: T[], all: boolean) {
    return all ? subtasks : subtasks.slice(0, PEEK);
}

export function splitColumns<G extends { tasks: number }>(groups: readonly G[]): [G[], G[]] {
    const weights = groups.map((group) => 1 + group.tasks);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let left = 0;
    const gaps = weights.map((weight) => {
        left += weight;
        return Math.abs(total - 2 * left);
    });
    const best = gaps.indexOf(Math.min(...gaps)) + 1;

    return [groups.slice(0, best), groups.slice(best)];
}
