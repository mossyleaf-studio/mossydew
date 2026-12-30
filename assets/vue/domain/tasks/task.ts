export type Quadrant = 'do_first' | 'schedule' | 'delegate' | 'eliminate';

export type RecurrenceUnit = 'day' | 'week' | 'month' | 'year';

export interface Recurrence {
    interval: number;
    unit: RecurrenceUnit;
}

export interface Task {
    id: string;
    title: string;
    notes: string | null;
    projectId: string | null;
    parentId: string | null;
    parentTitle: string | null;
    subtaskCount: number;
    subtasksDone: number;
    plannedOn: string | null;
    dueOn: string | null;
    quadrant: Quadrant | null;
    rank: number;
    estimateMinutes: number | null;
    recurrence: Recurrence | null;
    done: boolean;
    completedAt: string | null;
    createdAt: string;
}

export type Translate = (key: string, named?: Record<string, unknown>) => string;

export type CountTranslate = Translate & ((key: string, named: Record<string, unknown>, count: number) => string);

export interface QuickActions {
    pickable: (task: Task) => boolean;
    pick: (task: Task) => unknown;
    postpone: (task: Task) => Promise<unknown>;
}
