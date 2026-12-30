<script setup lang="ts">
import { reactive, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { DialogClose } from 'reka-ui';
import BaseButton from '../ui/BaseButton.vue';
import BaseDatePicker from '../ui/BaseDatePicker.vue';
import BaseModal from '../ui/BaseModal.vue';
import FormField from '../ui/FormField.vue';
import { useChanged } from '../../composables/useChanged.ts';
import { useDates } from '../../../application/useDates.ts';
import { useToast } from '../../../application/useToast.ts';
import { addDays } from '../../../domain/tasks/days.ts';
import { describeError, fieldErrors } from '../../../application/describeError.ts';
import type { NewGoal } from '../../../domain/social/goal.ts';

const props = defineProps<{
    friends: readonly { id: string; displayName: string }[];
    create: (goal: NewGoal) => Promise<unknown>;
}>();
const open = defineModel<boolean>('open', { required: true });

const { t } = useI18n();
const toast = useToast();
const { today } = useDates();
const saving = ref(false);
const errors = ref<Record<string, string | undefined>>({});
const formId = useId();
const form = reactive<{ title: string; target: string; endsOn: string | null; friendIds: string[] }>({ title: '', target: '20', endsOn: null, friendIds: [] });
const { changed, take } = useChanged(() => ({ ...form, friendIds: [...form.friendIds].sort() }));

watch(open, (opened) => {
    if (!opened) return;
    Object.assign(form, { title: '', target: '20', endsOn: addDays(today.value, 14), friendIds: props.friends.map((friend) => friend.id) });
    errors.value = {};
    take();
});

function toggle(id: string) {
    form.friendIds = form.friendIds.includes(id) ? form.friendIds.filter((other) => other !== id) : [...form.friendIds, id];
}

async function save() {
    saving.value = true;
    try {
        await props.create({ ...form, target: Number.parseInt(form.target, 10) || 0 });
        toast.success(t('friends.goals.created', { title: form.title.trim() }));
        open.value = false;
    } catch (error) {
        const fields = fieldErrors(error);
        if (fields) errors.value = fields;
        else toast.error(describeError(error));
    } finally {
        saving.value = false;
    }
}
</script>

<template>
    <BaseModal v-model:open="open" :title="t('friends.goals.new')" :changed="changed" :locked="saving">
        <form :id="formId" class="goal-dialog" @submit.prevent="save">
            <FormField :label="t('friends.goals.name')" :error="errors['title']">
                <input v-model="form.title" type="text" maxlength="80" required>
            </FormField>
            <div class="goal-dialog__pair">
                <FormField :label="t('friends.goals.target')" :error="errors['target']">
                    <input v-model="form.target" type="text" inputmode="numeric" maxlength="4" class="control goal-dialog__target" required>
                </FormField>
                <FormField :label="t('friends.goals.endsOn')" as="div" :error="errors['endsOn']">
                    <BaseDatePicker v-model="form.endsOn" />
                </FormField>
            </div>
            <FormField :label="t('friends.goals.with')" as="div" :error="errors['friendIds']">
                <div class="goal-dialog__friends">
                    <button v-for="friend in friends" :key="friend.id" type="button" class="goal-dialog__friend" :aria-pressed="form.friendIds.includes(friend.id)" @click="toggle(friend.id)">{{ friend.displayName }}</button>
                </div>
            </FormField>
        </form>
        <template #footer>
            <DialogClose as-child><BaseButton variant="ghost">{{ t('common.cancel') }}</BaseButton></DialogClose>
            <BaseButton type="submit" :form="formId" :loading="saving">{{ t('friends.goals.create') }}</BaseButton>
        </template>
    </BaseModal>
</template>

<style scoped>
.goal-dialog { display: flex; flex-direction: column; gap: var(--space-4); }
.goal-dialog__pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: var(--space-4); }
.goal-dialog__target { width: 6rem; font-variant-numeric: tabular-nums; }
.goal-dialog__friends { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.goal-dialog__friend { padding: var(--space-1) var(--space-3); border: var(--border-width) solid var(--color-border); border-radius: var(--radius-pill); background: var(--color-surface); color: var(--color-muted); cursor: pointer; }
.goal-dialog__friend[aria-pressed="true"] { border-color: var(--color-accent); background: var(--color-accent-soft); color: var(--color-ink); }
</style>
