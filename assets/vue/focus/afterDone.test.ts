import { describe, expect, it } from 'vitest';
import { afterDone } from './afterDone.ts';

const sub = (id: string, done = false) => ({ id, parentId: 'p', done });
const entry = (id: string, parentId: string | null = null) => ({ task: { id, parentId }, reason: 'unsorted', dueOn: null });

describe('afterDone', () => {
    it('a step with an open sibling leads to that sibling', () => {
        const siblings = [sub('s1', true), sub('s2'), sub('s3')];
        expect(afterDone(sub('s1'), siblings, [entry('x')])).toEqual({ task: siblings[1], reason: null, dueOn: null });
    });

    it('ignores the completed step even when the read still shows it open', () => {
        const siblings = [sub('s1'), sub('s2')];
        expect(afterDone(sub('s1'), siblings, [])!.task).toBe(siblings[1]);
    });

    it('the last step falls back to the first suggestion that is neither the step nor its parent', () => {
        const next = [entry('s1', 'p'), entry('p'), entry('y')];
        expect(afterDone(sub('s1'), [sub('s1', true)], next)).toBe(next[2]);
    });

    it('a top-level task falls back to the next suggestion', () => {
        const next = [entry('t'), entry('u')];
        expect(afterDone({ id: 't', parentId: null }, [], next)).toBe(next[1]);
    });

    it('finds nothing without suggestions', () => {
        expect(afterDone({ id: 't', parentId: null }, [], undefined)).toBeNull();
        expect(afterDone({ id: 't', parentId: null }, [], null)).toBeNull();
        expect(afterDone({ id: 't', parentId: null }, [], [])).toBeNull();
    });

    it('finds nothing when the suggestions hold only the item or its parent', () => {
        expect(afterDone(sub('s1'), [sub('s1', true)], [entry('s1', 'p'), entry('p')])).toBeNull();
    });
});
