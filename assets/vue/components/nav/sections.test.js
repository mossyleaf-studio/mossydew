import { describe, expect, it } from 'vitest';
import { entryOf, sectionOf } from './sections.js';

const garden = ['/herbarium', '/greenhouse', '/achievements', '/stats'];
const paths = (section) => section.tabs.map((tab) => tab.to);

describe('sectionOf', () => {
    it.each(['/matrix', '/upcoming', '/all', '/done'])('%s is a task view', (path) => {
        expect(sectionOf(path)).toEqual({
            name: 'nav.taskViews',
            tabs: [
                { to: '/matrix', label: 'nav.matrix' },
                { to: '/upcoming', label: 'nav.upcoming' },
                { to: '/all', label: 'nav.all' },
                { to: '/done', label: 'nav.done' },
            ],
        });
    });

    it.each(['/herbarium', '/greenhouse', '/mysteries', '/achievements', '/stats'])('%s is in the garden', (path) => {
        expect(sectionOf(path).name).toBe('nav.garden');
    });

    it.each(['/', '/inbox', '/inbox/sort', '/projects', '/projects/01HX', '/friends', '/settings', '/credits', '/focus/01HX', '/nope'])('%s has no section', (path) => {
        expect(sectionOf(path)).toBeNull();
    });

    it('lists Mysteries only when enabled, between Greenhouse and Achievements', () => {
        expect(paths(sectionOf('/stats', true))).toEqual(['/herbarium', '/greenhouse', '/mysteries', '/achievements', '/stats']);
        expect(paths(sectionOf('/stats', false))).toEqual(garden);
        expect(paths(sectionOf('/stats'))).toEqual(garden);
    });

    it('still gives the strip on /mysteries when it is off', () => {
        expect(paths(sectionOf('/mysteries', false))).toEqual(garden);
    });
});

describe('entryOf', () => {
    it.each([
        ['/', '/'],
        ['/inbox', '/inbox'],
        ['/inbox/sort', '/inbox'],
        ['/upcoming', '/matrix'],
        ['/all', '/matrix'],
        ['/matrix', '/matrix'],
        ['/done', '/matrix'],
        ['/herbarium', '/herbarium'],
        ['/stats', '/herbarium'],
        ['/mysteries', '/herbarium'],
        ['/friends', '/friends'],
        ['/friends/join/abc', '/friends'],
        ['/settings', '/settings'],
        ['/credits', '/settings'],
        ['/projects', null],
        ['/projects/01HX', null],
        ['/focus/01HX', null],
        ['/nope', null],
        ['/constructor', null],
    ])('entryOf(%s) is %s', (path, entry) => {
        expect(entryOf(path)).toBe(entry);
    });
});
