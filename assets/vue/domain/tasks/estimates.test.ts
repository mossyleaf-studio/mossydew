import { describe, expect, it } from 'vitest';
import { createI18n } from 'vue-i18n';
import en from '../../i18n/en/tasks.json';
import fr from '../../i18n/fr/tasks.json';
import { DAY_BUDGET, ESTIMATES, dayBudget, doneAround, durationLabel, durationWords } from './estimates.ts';
import type { Task } from './task.ts';

const TODAY = '2026-12-06';
const tr = (locale: 'en' | 'fr') => {
    const { global } = createI18n({ legacy: false, locale, messages: JSON.parse(JSON.stringify({ en: { tasks: en }, fr: { tasks: fr } })) });
    return (key: string, named: Record<string, unknown> = {}): string => global.t(key, named);
};
const task = (id: number, estimateMinutes: number | null, extra: Partial<Task> = {}) => ({
    id: String(id),
    estimateMinutes,
    done: false,
    quadrant: null,
    rank: 0,
    title: 'Task',
    plannedOn: null,
    dueOn: null,
    parentId: null,
    createdAt: `2026-12-06T09:0${id}:00+00:00`,
    ...extra,
} satisfies Partial<Task>);
const budget = (tasks: ReturnType<typeof task>[]) => dayBudget(tasks, TODAY);

describe('estimates', () => {
    it('offers the six chips and a 5 h budget', () => {
        expect(ESTIMATES).toEqual([5, 15, 30, 60, 120, 240]);
        expect(DAY_BUDGET).toBe(300);
    });

    it('totals open estimates and counts the tasks without one', () => {
        const result = budget([task(1, 120), task(2, 120), task(3, 30), task(4, null), task(5, 240, { done: true })]);
        expect(result).toMatchObject({ total: 270, unestimated: 1, over: false });
    });

    it('does not count a subtask twice', () => {
        expect(budget([task(1, 60), task(2, 15, { parentId: '1' })]).total).toBe(60);
        expect(budget([task(1, null), task(2, 15, { parentId: '1' }), task(3, 30, { parentId: '1' })])).toMatchObject({ total: 45, unestimated: 0 });
        expect(budget([task(2, 15, { parentId: '9' })]).total).toBe(15);
    });

    it('is over budget above 300 minutes only', () => {
        expect(budget([task(1, 240), task(2, 60)]).over).toBe(false);
        expect(budget([task(1, 240), task(2, 60), task(3, 5)]).over).toBe(true);
    });

    it('halves the budget on a low-energy day', () => {
        expect(dayBudget([task(1, 120), task(2, 30)], TODAY, true).over).toBe(false);
        expect(dayBudget([task(1, 120), task(2, 30), task(3, 5)], TODAY, true).over).toBe(true);
        expect(dayBudget([task(1, 240), task(2, 60)], TODAY, false).over).toBe(false);
        expect(dayBudget([task(1, 240), task(2, 30), task(3, 5)], TODAY, true).suggestion?.id).toBe('1');
    });

    it('suggests the largest movable task, ties going to the later one', () => {
        expect(budget([task(1, 240), task(2, 60), task(3, 30, { dueOn: TODAY })]).suggestion?.id).toBe('1');
        expect(budget([task(1, 5), task(2, 120), task(3, 60), task(4, 240, { dueOn: TODAY })]).suggestion?.id).toBe('2');
        expect(budget([task(1, 120), task(2, 120), task(3, 120)]).suggestion?.id).toBe('3');
        expect(budget([task(1, 240), task(2, 15, { parentId: '1' }), task(3, 120)]).suggestion?.id).toBe('3');
        expect(budget([task(1, 60), task(2, 240, { dueOn: '2026-12-07' }), task(3, 5), task(4, null)]).suggestion?.id).toBe('2');
        expect(budget([task(1, 240, { dueOn: '2026-12-01' }), task(2, 120, { dueOn: '2026-12-05' })]).suggestion).toBeNull();
        expect(budget([task(1, 240, { dueOn: TODAY }), task(2, 60, { dueOn: '2026-12-05' }), task(3, 30, { dueOn: '2026-12-09' })]).suggestion?.id).toBe('3');
        expect(budget([task(1, 240), task(2, 60, { dueOn: TODAY }), task(3, null, { parentId: '1' }), task(4, 15, { parentId: '1' }), task(5, 5, { dueOn: TODAY })]).suggestion).toBeNull();
    });

    it('never suggests the Next up card task', () => {
        expect(dayBudget([task(1, 240), task(2, 120), task(3, 5)], TODAY, false, '1').suggestion?.id).toBe('2');
        expect(dayBudget([task(1, 240), task(2, 120, { dueOn: TODAY })], TODAY, false, '1')).toMatchObject({ over: true, suggestion: null });
        expect(dayBudget([task(1, 240), task(2, 120)], TODAY, true, '2').suggestion?.id).toBe('1');
    });

    it('suggests nothing when nothing qualifies or when under budget', () => {
        const result = budget([task(1, 240, { dueOn: TODAY }), task(2, 120, { dueOn: TODAY })]);
        expect(result).toMatchObject({ over: true, suggestion: null });
        expect(budget([task(1, 60)]).suggestion).toBeNull();
    });

    it('writes durations in words', () => {
        const minutes = [5, 45, 60, 200, 185, 240];
        expect(minutes.map((value) => durationWords(value, tr('en')))).toEqual(['5 min', '45 min', '1 h', '3 h 20 min', '3 h 5 min', '4 h']);
        expect(minutes.map((value) => durationWords(value, tr('fr')))).toEqual(['5 min', '45 min', '1 h', '3 h 20', '3 h 05', '4 h']);
    });

    it('says half a day only on the chips', () => {
        expect(durationLabel(240, tr('en'))).toBe('Half a day');
        expect(durationLabel(240, tr('fr'))).toBe('Demi-journée');
        expect(durationLabel(60, tr('en'))).toBe('1 h');
    });
});

describe('doneAround', () => {
    const at = (hours: number, minutes: number, seconds = 0, day = 7) => Date.UTC(2026, 11, day, hours, minutes, seconds);

    it('rounds the end up to the next 5-minute mark', () => {
        expect(doneAround(at(10, 37, 20), 60)).toBe(at(11, 40));
    });

    it('keeps an exact mark', () => {
        expect(doneAround(at(10, 35), 60)).toBe(at(11, 35));
    });

    it('crosses midnight', () => {
        expect(doneAround(at(23, 20), 60)).toBe(at(0, 20, 0, 8));
    });

    it('reads in the given time zone', () => {
        const clock = (timeZone: string) => new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', timeZone }).format(doneAround(at(10, 37, 20), 60));
        expect([clock('Europe/Paris'), clock('America/New_York')]).toEqual(['12:40', '6:40']);
    });
});
