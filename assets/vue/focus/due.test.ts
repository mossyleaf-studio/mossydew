import { describe, expect, it } from 'vitest';
import { dueText } from './due.ts';

describe('dueText', () => {
    const t = (key: string, params?: Record<string, unknown>) => `${key}${params ? JSON.stringify(params) : ''}`;
    const dates = { weekday: (d: string) => `weekday ${d}`, short: (d: string) => `short ${d}`, dayMonth: (d: string) => `dayMonth ${d}` };

    it.each([
        ['2026-12-07', 'focus.due.today'],
        ['2026-12-08', 'focus.due.tomorrow'],
        ['2026-12-11', 'focus.due.soon{"count":4,"day":"weekday 2026-12-11"}'],
        ['2026-12-14', 'focus.due.soon{"count":7,"day":"short 2026-12-14"}'],
        ['2026-12-06', 'tasks.wasDue.yesterday{"weekday":"weekday 2026-12-06","date":"dayMonth 2026-12-06"}'],
        ['2026-12-02', 'tasks.wasDue.weekday{"weekday":"weekday 2026-12-02","date":"dayMonth 2026-12-02"}'],
        ['2026-11-30', 'tasks.wasDue.past{"weekday":"weekday 2026-11-30","date":"short 2026-11-30"}'],
    ])('reads %s', (dueOn, expected) => {
        expect(dueText(dueOn, '2026-12-07', t, dates)).toBe(expected);
    });
});
