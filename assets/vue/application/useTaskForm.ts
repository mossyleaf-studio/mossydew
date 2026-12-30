import { computed, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { parseInterval } from '../domain/tasks/recurrence.ts';
import type { Quadrant, RecurrenceUnit, Task } from '../domain/tasks/task.ts';
import { classifyTask, editTask, estimateTask } from '../infrastructure/api/tasks.ts';
import { describeError, fieldErrors } from './describeError.ts';
import { useToast } from './useToast.ts';

interface Form {
    title: string;
    notes: string;
    projectId: string | null;
    dueOn: string | null;
    quadrant: Quadrant | null;
    estimateMinutes: number | null;
    repeatUnit: RecurrenceUnit | null;
    repeatInterval: string;
}

export function useTaskForm() {
    const { t } = useI18n();
    const toast = useToast();
    const form = reactive<Form>({ title: '', notes: '', projectId: null, dueOn: null, quadrant: null, estimateMinutes: null, repeatUnit: null, repeatInterval: '1' });
    const errors = ref<NonNullable<ReturnType<typeof fieldErrors>>>({});
    const saving = ref(false);
    const interval = computed(() => parseInterval(form.repeatInterval));
    const recurrence = computed(() => (form.repeatUnit && interval.value !== null ? { interval: interval.value, unit: form.repeatUnit } : null));

    function fill(task: Task) {
        Object.assign(form, {
            title: task.title,
            notes: task.notes ?? '',
            projectId: task.projectId,
            dueOn: task.dueOn,
            quadrant: task.quadrant,
            estimateMinutes: task.estimateMinutes ?? null,
            repeatUnit: task.recurrence?.unit ?? null,
            repeatInterval: String(task.recurrence?.interval ?? 1),
        });
        errors.value = {};
    }

    async function save(task: Task) {
        errors.value = {};
        if (form.repeatUnit && interval.value === null) {
            errors.value = { 'recurrence.interval': t('tasks.repeat.invalid') };
            return false;
        }
        saving.value = true;
        try {
            await editTask(task, { title: form.title, notes: form.notes, projectId: form.projectId, dueOn: form.dueOn, recurrence: recurrence.value });
            if (form.quadrant !== task.quadrant) await classifyTask(task, form.quadrant);
            if (form.estimateMinutes !== (task.estimateMinutes ?? null)) await estimateTask(task, form.estimateMinutes);
            return true;
        } catch (error) {
            const fields = fieldErrors(error);
            if (fields) errors.value = fields;
            else toast.error(describeError(error));
            return false;
        } finally {
            saving.value = false;
        }
    }

    return { form, errors, saving, interval, recurrence, fill, save };
}
