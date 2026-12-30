import { computed, ref, watch } from 'vue';
import type { Task } from '../domain/tasks/task.ts';
import { saveBrainDump } from '../infrastructure/api/brainDump.ts';
import { describeError, fieldErrors } from './describeError.ts';

const draft = ref('');

export function useBrainDump() {
    const open = ref(false);
    const saving = ref(false);
    const error = ref<string | null>(null);
    const saved = ref<Task[] | null>(null);
    const count = computed(() => draft.value.split(/\r\n|\r|\n/).filter((line) => line.trim() !== '').length);

    watch(open, (value) => {
        if (!value) {
            saved.value = null;
            error.value = null;
        }
    });

    async function save() {
        if (!count.value || saving.value) return false;
        saving.value = true;
        error.value = null;
        try {
            saved.value = await saveBrainDump(draft.value);
            draft.value = '';
            return true;
        } catch (failure) {
            error.value = fieldErrors(failure)?.['text'] ?? describeError(failure);
            return false;
        } finally {
            saving.value = false;
        }
    }

    return { draft, count, open, saving, error, saved, save };
}
