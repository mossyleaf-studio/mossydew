import type { Quadrant } from '../tasks/task.ts';

export interface Statistics {
    today: string;
    totals: { completed: number; completedThisWeek: number; completedThisMonth: number; open: number; overdue: number };
    streak: number;
    bestStreak: number;
    perDay: { date: string; count: number }[];
    byQuadrant: Partial<Record<Quadrant | 'unsorted', number>>;
    byProject: { id: string | null; name: string | null; color: string | null; count: number }[];
    onTime: { onTime: number; late: number };
}
