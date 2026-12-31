import { describe, expect, it } from 'vitest';
import type { Sortable } from './compareTasks.ts';
import { groupByDay } from './upcoming.ts';

const task = (id: string, days: Partial<Sortable>): Sortable => ({ id, title: id, done: false, quadrant: null, dueOn: null, plannedOn: null, createdAt: '', ...days });

describe('groupByDay', () => {
    it('lists each day, empty ones included, by planned day before deadline and in the order of every list', () => {
        const tasks = [
            task('due', { dueOn: '2026-01-01' }),
            task('planned-later', { plannedOn: '2026-01-03', dueOn: '2026-01-01' }),
            task('water', { plannedOn: '2026-01-01', quadrant: 'do_first' }),
        ];

        const grouped = groupByDay(['2026-01-01', '2026-01-02', '2026-01-03'], tasks);

        expect(grouped.map(({ day, tasks: listed }) => [day, listed.map(({ id }) => id)])).toEqual([
            ['2026-01-01', ['water', 'due']],
            ['2026-01-02', []],
            ['2026-01-03', ['planned-later']],
        ]);
    });
});
