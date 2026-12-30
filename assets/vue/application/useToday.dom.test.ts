import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref, type Ref } from 'vue';
import type { TodayView } from '../domain/tasks/views.ts';

const mocks = vi.hoisted(() => ({ loadToday: vi.fn() }));

vi.mock('../infrastructure/api/tasks.ts', () => ({ loadToday: mocks.loadToday, loadTask: vi.fn() }));
vi.mock('./useAdhdMode.ts', () => ({ adhdMode: { value: true } }));
vi.mock('./useFocusTimer.ts', () => ({ useFocusTimer: () => ({ timer: { value: null }, restore: () => {} }) }));

const task = (id: string) => ({ id, parentId: null, done: false, dueOn: null, plannedOn: '2026-12-30' });
const day = (ids: string[], lowEnergy = false) => ({
    date: '2026-12-30', today: ids.map(task), earlier: [], done: [], lowEnergy,
    next: ids.map((id) => ({ task: task(id), reason: 'schedule', dueOn: null })),
}) as unknown as TodayView;

describe('useToday', () => {
    let target: Ref<TodayView | null>;

    async function open(view: TodayView) {
        mocks.loadToday.mockImplementation((ref_: Ref<TodayView | null>) => {
            target = ref_;
            ref_.value = view;
            return Promise.resolve();
        });
        const { useToday } = await import('./useToday.ts');
        return effectScope().run(() => useToday(ref(0)))!;
    }

    beforeEach(() => {
        vi.resetModules();
        vi.unstubAllGlobals();
        window.localStorage.clear();
    });

    it('keeps the chosen task after a refresh and a reload', async () => {
        const today = await open(day(['a', 'b']));
        today.swap();
        target.value = day(['a', 'b']);
        await nextTick();
        expect(today.entry.value?.task.id).toBe('b');

        const reloaded = await open(day(['a', 'b']));
        expect(reloaded.entry.value?.task.id).toBe('b');
    });

    it('falls back to the first suggestion once the choice is gone', async () => {
        const today = await open(day(['a', 'b']));
        today.swap();
        target.value = day(['a', 'c']);
        await nextTick();

        expect(today.entry.value?.task.id).toBe('a');
    });

    it('forgets the choice when low energy changes', async () => {
        const today = await open(day(['a', 'b']));
        today.swap();
        target.value = day(['a', 'b'], true);
        await nextTick();

        expect(today.entry.value?.task.id).toBe('a');
        expect((await open(day(['a', 'b'], true))).entry.value?.task.id).toBe('a');
    });

    it('opens and takes a choice when the storage is refused', async () => {
        const refuse = () => { throw new Error('refused'); };
        vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
        const today = await open(day(['a', 'b']));
        today.swap();

        expect(today.entry.value?.task.id).toBe('b');
        const { useBudgetNote } = await import('./useBudgetNote.ts');
        const note = useBudgetNote();
        note.dismiss('2026-12-30');
        expect(note.dismissedOn.value).toBe('2026-12-30');
    });
});
