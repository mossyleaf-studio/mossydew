import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Task } from '../domain/tasks/task.ts';
import { useTaskForm } from './useTaskForm.ts';

const mocks = vi.hoisted(() => ({
    api: { editTask: vi.fn(), classifyTask: vi.fn(), estimateTask: vi.fn() },
    toast: { error: vi.fn() },
}));

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('../infrastructure/api/tasks.ts', () => mocks.api);
vi.mock('./useToast.ts', () => ({ useToast: () => mocks.toast }));
vi.mock('./describeError.ts', () => ({ describeError: (error: Error) => error.message, fieldErrors: () => null }));

const task = { id: 'a', title: 'A', notes: null, projectId: null, dueOn: null, quadrant: null, estimateMinutes: null, recurrence: null } as unknown as Task;
const steps = ['editTask', 'classifyTask', 'estimateTask'] as const;

function changed() {
    const form = useTaskForm();
    form.fill(task);
    form.form.quadrant = 'do_first';
    form.form.estimateMinutes = 15;
    return form;
}

describe('useTaskForm', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('sends the edit, then the quadrant, then the estimate, each after the previous answer', async () => {
        const sent: string[] = [];
        steps.forEach((step) => mocks.api[step].mockImplementation(async () => {
            sent.push(`${step} sent`);
            await Promise.resolve();
            sent.push(`${step} answered`);
        }));

        expect(await changed().save(task)).toBe(true);

        expect(sent).toEqual(steps.flatMap((step) => [`${step} sent`, `${step} answered`]));
        expect(mocks.api.classifyTask).toHaveBeenCalledWith(task, 'do_first');
    });

    it.each(steps.map((step, index) => [step, index] as const))('stops when %s fails', async (step, index) => {
        mocks.api[step].mockRejectedValue(new Error('no'));
        const form = changed();

        expect(await form.save(task)).toBe(false);

        steps.forEach((each, at) => expect(mocks.api[each]).toHaveBeenCalledTimes(at <= index ? 1 : 0));
        expect(mocks.toast.error).toHaveBeenCalledWith('no');
        expect(form.saving.value).toBe(false);
        expect(form.form.estimateMinutes).toBe(15);
    });
});
