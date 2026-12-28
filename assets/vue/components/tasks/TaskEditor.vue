<script setup lang="ts">
import type { Quadrant, RecurrenceUnit, Task } from '../../tasks/task.ts';
import { computed, reactive, ref, useId, watch } from 'vue';
import { Trash2 } from '../../icons.ts';
import { useI18n } from 'vue-i18n';
import { DialogClose } from 'reka-ui';
import BaseButton from '../ui/BaseButton.vue';
import BaseDatePicker from '../ui/BaseDatePicker.vue';
import BaseModal from '../ui/BaseModal.vue';
import BaseSelect from '../ui/BaseSelect.vue';
import ConfirmButton from '../ui/ConfirmButton.vue';
import FormField from '../ui/FormField.vue';
import DurationChips from './DurationChips.vue';
import QuadrantPicker from './QuadrantPicker.vue';
import SubtaskChecklist from './SubtaskChecklist.vue';
import { adhdMode } from '../../composables/useAdhdMode.ts';
import { ApiError, useApi } from '../../composables/useApi.ts';
import { useChanged } from '../../composables/useChanged.ts';
import { useProjects } from '../../composables/useProjects.ts';
import { useTaskActions } from '../../composables/useTaskActions.ts';
import { useTaskEditor } from '../../composables/useTaskEditor.ts';
import { useToast } from '../../composables/useToast.ts';
import { RECURRENCE_UNITS, parseInterval, recurrenceLabel } from '../../tasks/recurrence.ts';

const props = withDefaults(defineProps<{
    task?: Task | null;
}>(), { task: null });
const open = defineModel<boolean>('open', { required: true });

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

const { t } = useI18n();
const api = useApi();
const toast = useToast();
const actions = useTaskActions();
const { projects } = useProjects();

const form = reactive<Form>({ title: '', notes: '', projectId: null, dueOn: null, quadrant: null, estimateMinutes: null, repeatUnit: null, repeatInterval: '1' });
const errors = ref<ApiError['fieldErrors']>({});
const saving = ref(false);
const step = ref('');
const addingStep = ref(false);
const checklist = ref<InstanceType<typeof SubtaskChecklist> | null>(null);
const modal = ref<InstanceType<typeof BaseModal> | null>(null);
const editor = useTaskEditor();
const formId = useId();
const { changed, take } = useChanged(() => ({ ...form, repeatInterval: form.repeatUnit ? form.repeatInterval : null, step: step.value.trim() }));

watch(() => [open.value, props.task], () => {
    if (!open.value || !props.task) return;
    Object.assign(form, {
        title: props.task.title,
        notes: props.task.notes ?? '',
        projectId: props.task.projectId,
        dueOn: props.task.dueOn,
        quadrant: props.task.quadrant,
        estimateMinutes: props.task.estimateMinutes ?? null,
        repeatUnit: props.task.recurrence?.unit ?? null,
        repeatInterval: String(props.task.recurrence?.interval ?? 1),
    });
    errors.value = {};
    step.value = '';
    take();
}, { immediate: true });

const projectOptions = computed(() => [
    { value: null, label: t('projects.none') },
    ...projects.value.map((project) => ({ value: project.id, label: project.name, color: project.color })),
]);

const interval = computed(() => parseInterval(form.repeatInterval));

const recurrence = computed(() => (form.repeatUnit && interval.value !== null ? { interval: interval.value, unit: form.repeatUnit } : null));

const unitOptions = computed(() => [
    { value: null, label: t('tasks.repeat.never') },
    ...RECURRENCE_UNITS.map((unit) => ({ value: unit, label: t(`tasks.repeat.units.${unit}`, interval.value ?? 1) })),
]);

async function save() {
    const task = props.task;
    if (!task) return;
    errors.value = {};
    if (form.repeatUnit && interval.value === null) {
        errors.value = { 'recurrence.interval': t('tasks.repeat.invalid') };
        return;
    }
    saving.value = true;
    try {
        await api.patch(`/api/tasks/${task.id}`, { title: form.title, notes: form.notes, projectId: form.projectId, dueOn: form.dueOn, recurrence: recurrence.value });
        if (form.quadrant !== task.quadrant) await api.post(`/api/tasks/${task.id}/classify`, { quadrant: form.quadrant });
        if (form.estimateMinutes !== (task.estimateMinutes ?? null)) await api.post(`/api/tasks/${task.id}/estimate`, { minutes: form.estimateMinutes });
        open.value = false;
    } catch (error) {
        if (error instanceof ApiError && error.violations.length) errors.value = error.fieldErrors;
        else toast.error((error as Error).message);
    } finally {
        saving.value = false;
    }
}

const deleteConsequence = computed(() => {
    const count = checklist.value?.subtasks?.length ?? props.task?.subtaskCount;
    const parts = [
        count ? t('tasks.subtasks.deletedToo', { count }, count) : null,
        props.task?.recurrence ? t('tasks.editor.noMoreRepeats') : null,
    ].filter(Boolean).join(' · ');
    return parts ? parts.charAt(0).toUpperCase() + parts.slice(1) : undefined;
});

function openSubtask(subtask: Task) {
    modal.value?.leave(() => editor.edit(subtask));
}

async function remove() {
    if (props.task && await actions.remove(props.task)) open.value = false;
}
</script>

<template>
    <BaseModal ref="modal" v-model:open="open" :title="t('tasks.editor.title')" :name="task?.title" wide :changed="changed" :locked="saving || addingStep">
        <form v-if="task" :id="formId" class="task-editor" @submit.prevent="save">
            <FormField :label="t('tasks.editor.name')" :error="errors['title']">
                <input v-model="form.title" type="text" maxlength="200" required>
            </FormField>
            <FormField :label="t('tasks.editor.notes')" :error="errors['notes']">
                <textarea v-model="form.notes" rows="3" />
            </FormField>
            <p v-if="task.parentId" class="task-editor__parent">{{ t('tasks.subtasks.of', { title: task.parentTitle }) }}</p>
            <div class="task-editor__pair">
                <FormField v-if="!task.parentId" :label="t('tasks.editor.project')" as="div">
                    <BaseSelect v-model="form.projectId" :options="projectOptions" />
                </FormField>
                <FormField :label="t('tasks.editor.deadline')" as="div" :error="errors['dueOn']">
                    <BaseDatePicker v-model="form.dueOn" />
                </FormField>
            </div>
            <FormField v-if="!task.parentId" :label="t('tasks.subtasks.title')" as="div" :hint="t('tasks.subtasks.hint')">
                <SubtaskChecklist ref="checklist" v-model:draft="step" v-model:saving="addingStep" :task="task" @edit="openSubtask" />
            </FormField>
            <FormField v-if="!task.done && !task.parentId" :label="t('tasks.editor.repeat')" as="div" :error="errors['recurrence.interval']" :hint="recurrenceLabel(recurrence, t)">
                <div class="task-editor__repeat">
                    <input
                        v-if="form.repeatUnit"
                        v-model="form.repeatInterval"
                        type="text"
                        inputmode="numeric"
                        maxlength="3"
                        class="control task-editor__interval"
                        :aria-label="t('tasks.repeat.interval')"
                    >
                    <BaseSelect v-model="form.repeatUnit" :options="unitOptions" />
                </div>
            </FormField>
            <FormField :label="t('tasks.editor.matrix')" as="div">
                <QuadrantPicker v-model="form.quadrant" />
            </FormField>
            <FormField v-if="adhdMode" :label="t('tasks.estimate.label')" as="div" :hint="t('tasks.estimate.hint')">
                <DurationChips v-model="form.estimateMinutes" :label="t('tasks.estimate.label')" />
            </FormField>
        </form>
        <template v-if="task" #footer>
            <span class="modal__footer-start"><ConfirmButton variant="danger-text" :icon="Trash2" :label="t('tasks.editor.delete')" :short-label="t('tasks.editor.deleteShort')" :title="t('tasks.editor.deleteTitle', { title: task.title })" :consequence="deleteConsequence" :message="t('tasks.editor.deleteMessage')" :confirm-label="t('tasks.editor.delete')" @confirm="remove" /></span>
            <DialogClose as-child><BaseButton variant="ghost">{{ t('common.cancel') }}</BaseButton></DialogClose>
            <BaseButton type="submit" :form="formId" :loading="saving">{{ t('tasks.editor.save') }}</BaseButton>
        </template>
    </BaseModal>
</template>

<style scoped>
.task-editor { display: flex; flex-direction: column; gap: var(--space-4); }
.task-editor__parent { margin: 0; color: var(--color-muted); font-size: var(--font-size-sm); }
.task-editor__pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: var(--space-4); }
.task-editor__repeat { display: flex; gap: var(--space-2); }
.task-editor__interval { flex: none; width: 4.5rem; text-align: center; font-variant-numeric: tabular-nums; }
</style>
