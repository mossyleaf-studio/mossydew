import { describe, expect, it } from 'vitest';
import { entryOf, sectionOf } from './sections.ts';

const garden = ['/greenhouse', '/herbarium'];
const paths = (section: ReturnType<typeof sectionOf>) => section!.tabs.map((tab) => tab.to);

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

    it.each(['/greenhouse', '/herbarium', '/mysteries'])('%s is in the garden', (path) => {
        expect(sectionOf(path)!.name).toBe('nav.garden');
    });

    it.each(['/stats', '/achievements'])('%s is in progress', (path) => {
        expect(sectionOf(path)).toEqual({
            name: 'nav.progress',
            tabs: [
                { to: '/stats', label: 'nav.stats' },
                { to: '/achievements', label: 'nav.achievements' },
            ],
        });
        expect(sectionOf(path, true)).toEqual(sectionOf(path, false));
    });

    it.each(['/', '/inbox', '/inbox/sort', '/projects', '/projects/01HX', '/friends', '/settings', '/settings/changelog', '/credits', '/focus/01HX', '/nope'])('%s has no section', (path) => {
        expect(sectionOf(path)).toBeNull();
    });

    it('lists Mysteries only when enabled, after Herbarium', () => {
        expect(paths(sectionOf('/herbarium', true))).toEqual(['/greenhouse', '/herbarium', '/mysteries']);
        expect(paths(sectionOf('/herbarium', false))).toEqual(garden);
        expect(paths(sectionOf('/herbarium'))).toEqual(garden);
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
        ['/greenhouse', '/greenhouse'],
        ['/herbarium', '/greenhouse'],
        ['/mysteries', '/greenhouse'],
        ['/stats', '/stats'],
        ['/achievements', '/stats'],
        ['/friends', '/friends'],
        ['/friends/join/abc', '/friends'],
        ['/settings', '/settings'],
        ['/settings/changelog', '/settings'],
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
