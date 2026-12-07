import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isOverdue, nextMonday, pastDay, relativeDay } from './days.js';

describe('days', () => {
    it('adds days across months and years', () => {
        expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
        expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    });

    it('finds next Monday like the next week shortcut', () => {
        expect(nextMonday('2026-12-07')).toBe('2026-12-14');
        expect(nextMonday('2026-12-06')).toBe('2026-12-07');
        expect(nextMonday('2026-12-05')).toBe('2026-12-07');
        expect(nextMonday('2026-12-09')).toBe('2026-12-14');
    });

    it('counts days across daylight saving time changes', () => {
        expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
        expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    });

    it('names relative days', () => {
        expect(relativeDay('2026-10-06', '2026-10-06')).toBe('today');
        expect(relativeDay('2026-10-07', '2026-10-06')).toBe('tomorrow');
        expect(relativeDay('2026-10-05', '2026-10-06')).toBe('yesterday');
        expect(relativeDay('2026-10-09', '2026-10-06')).toBe('weekday');
        expect(relativeDay('2026-11-09', '2026-10-06')).toBe('later');
        expect(relativeDay('2026-09-01', '2026-10-06')).toBe('past');
        expect(relativeDay(null, '2026-10-06')).toBeNull();
    });

    it('tells how long ago a past deadline was', () => {
        expect(pastDay('2026-10-05', '2026-10-06')).toBe('yesterday');
        expect(pastDay('2026-10-04', '2026-10-06')).toBe('weekday');
        expect(pastDay('2026-09-30', '2026-10-06')).toBe('weekday');
        expect(pastDay('2026-09-29', '2026-10-06')).toBe('past');
        expect(pastDay('2026-11-30', '2026-12-01')).toBe('yesterday');
        expect(pastDay('2026-12-27', '2027-01-02')).toBe('weekday');
        expect(pastDay('2026-12-26', '2027-01-02')).toBe('past');
    });

    it('flags open tasks past their deadline', () => {
        expect(isOverdue({ done: false, dueOn: '2026-10-05' }, '2026-10-06')).toBe(true);
        expect(isOverdue({ done: false, dueOn: '2026-10-06' }, '2026-10-06')).toBe(false);
        expect(isOverdue({ done: true, dueOn: '2026-10-01' }, '2026-10-06')).toBe(false);
    });
});
