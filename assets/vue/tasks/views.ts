import type { NextReason } from './nextUp.ts';
import type { Task } from './task.ts';

export interface TodayView {
    date: string;
    today: Task[];
    earlier: Task[];
    done: Task[];
    next: { task: Task; reason: NextReason; dueOn: string | null }[] | null;
    lowEnergy: boolean | null;
}
