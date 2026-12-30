import { describe, expect, it } from 'vitest';
import { withoutPending } from './withoutPending.ts';

const task = (id: string, parentId: string | null = null) => ({ id, parentId, done: false });

describe('withoutPending', () => {
    it('drops a pending task from a plain list', () => {
        expect(withoutPending([task('a'), task('b')], new Set(['a'])).map((each) => each.id)).toEqual(['b']);
    });

    it('drops its subtasks too', () => {
        expect(withoutPending([task('a'), task('s', 'a'), task('b')], new Set(['a'])).map((each) => each.id)).toEqual(['b']);
    });

    it('filters every list of a Today payload', () => {
        const payload = {
            date: '2026-12-07',
            today: [task('a'), task('b')],
            earlier: [task('c'), task('d', 'c')],
            done: [],
            next: [{ task: task('a'), reason: 'due' }, { task: task('b'), reason: 'quadrant' }],
        };

        const result = withoutPending(payload, new Set(['a', 'c']));

        expect(result.today.map((each) => each.id)).toEqual(['b']);
        expect(result.earlier).toEqual([]);
        expect(result.next.map((entry) => entry.task.id)).toEqual(['b']);
        expect(result.date).toBe('2026-12-07');
        expect(result.done).toBe(payload.done);
    });

    it('filters the days of a Done payload and drops an emptied day', () => {
        const untouched = { date: '2026-12-05', tasks: [task('a')] };
        const payload = {
            days: [
                { date: '2026-12-07', tasks: [task('s', 'p'), task('b')] },
                { date: '2026-12-06', tasks: [task('t', 'p')] },
                untouched,
            ],
            older: null,
        };

        const result = withoutPending(payload, new Set(['p']));

        expect(result.days).toEqual([{ date: '2026-12-07', tasks: [task('b')] }, untouched]);
        expect(result.days[1]).toBe(untouched);
        expect(withoutPending(payload, new Set(['x']))).toBe(payload);
    });

    it('returns the payload itself when nothing is pending', () => {
        const list = [task('a')];
        const payload = { today: list };

        expect(withoutPending(list, new Set())).toBe(list);
        expect(withoutPending(payload, new Set())).toBe(payload);
        expect(withoutPending(payload, new Set(['x']))).toBe(payload);
    });

    it('lets other payloads through', () => {
        const ids = new Set(['a']);
        const player = { level: 3, xp: 40 };
        const projects = [{ id: 'p1', name: 'Home' }];

        expect(withoutPending(player, ids)).toBe(player);
        expect(withoutPending(projects, ids)).toBe(projects);
        expect(withoutPending('v1', ids)).toBe('v1');
        expect(withoutPending(null, ids)).toBeNull();
    });
});
