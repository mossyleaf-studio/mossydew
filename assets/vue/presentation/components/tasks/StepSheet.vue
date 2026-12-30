<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { DialogClose } from 'reka-ui';
import BaseButton from '../ui/BaseButton.vue';
import BaseModal from '../ui/BaseModal.vue';
import { useStepSheet } from '../../../application/useStepSheet.ts';
import { useTaskChanges } from '../../../application/useTaskChanges.ts';
import { ignoreWhenUnavailable } from '../../composables/unavailableClick.ts';

const CHIPS = ['open', 'gather', 'sentence', 'message', 'desk', 'things'];
const MAX_STEPS = 5;

const { t } = useI18n();
const sheet = useStepSheet();
const changes = useTaskChanges();
const added = ref<string[]>([]);
const title = ref('');
const saving = ref(false);
const announcement = ref('');
const input = ref<HTMLInputElement | null>(null);
const doneButton = ref<InstanceType<typeof BaseButton> | null>(null);
const changed = computed(() => title.value.trim() !== '');

const open = computed({
    get: () => sheet.state.task !== null,
    set: (value) => {
        if (!value) sheet.close();
    },
});
const full = computed(() => added.value.length >= MAX_STEPS);
const prompt = computed(() => t(added.value.length ? 'focus.steps.then' : `focus.steps.${sheet.state.prompt}`));

watch(() => sheet.state.task, () => {
    added.value = [];
    title.value = '';
    announcement.value = '';
});

async function add(text: string) {
    const step = text.trim();
    const { task, onFirstAdd } = sheet.state;
    if (!task || !step || saving.value || full.value) return;
    const first = added.value.length === 0;
    saving.value = true;
    const created = await changes.addSubtask(task, step);
    saving.value = false;
    if (created === null) return;
    if (first) onFirstAdd?.();
    added.value.push(step);
    title.value = '';
    announcement.value = t('focus.steps.added', { title: step });
    await nextTick();
    (full.value ? doneButton.value?.$el : input.value)?.focus();
}
</script>

<template>
    <BaseModal v-model:open="open" :title="t('focus.steps.title')" :name="sheet.state.task?.title" :changed="changed" :locked="saving">
        <div class="step-sheet">
            <ol v-if="added.length" class="step-sheet__added">
                <li v-for="(step, index) in added" :key="index">{{ step }}</li>
            </ol>
            <p v-if="full" class="step-sheet__enough">{{ t('focus.steps.enough') }}</p>
            <form v-else class="step-sheet__form" @submit.prevent="add(title)">
                <label class="step-sheet__prompt" for="step-sheet-field">{{ prompt }}</label>
                <div v-if="!added.length" class="step-sheet__chips">
                    <button v-for="chip in CHIPS" :key="chip" type="button" class="step-sheet__chip" :aria-disabled="saving || undefined" @click.capture="ignoreWhenUnavailable" @click="add(t(`focus.steps.chips.${chip}`))">{{ t(`focus.steps.chips.${chip}`) }}</button>
                </div>
                <div class="step-sheet__row">
                    <input id="step-sheet-field" ref="input" v-model="title" class="control step-sheet__field" type="text" maxlength="200" autocomplete="off" enterkeyhint="next" :placeholder="added.length ? undefined : t('focus.steps.placeholder')" :readonly="saving">
                    <BaseButton type="submit" :loading="saving" :disabled="!title.trim()">{{ t('focus.steps.add') }}</BaseButton>
                </div>
            </form>
            <p class="visually-hidden" aria-live="polite">{{ announcement }}</p>
        </div>
        <template v-if="added.length" #footer>
            <DialogClose as-child><BaseButton ref="doneButton">{{ t('focus.steps.done') }}</BaseButton></DialogClose>
        </template>
    </BaseModal>
</template>

<style scoped>
.step-sheet { display: flex; flex-direction: column; gap: var(--space-4); }
.step-sheet__added { display: flex; flex-direction: column; gap: var(--space-1); margin: 0; padding-inline-start: var(--space-5); overflow-wrap: anywhere; }
.step-sheet__enough, .step-sheet__form { margin: 0; }
.step-sheet__form { display: flex; flex-direction: column; gap: var(--space-3); }
.step-sheet__prompt { font-weight: 600; font-size: var(--font-size-md); }
.step-sheet__chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.step-sheet__chip { min-height: 2.75rem; padding: var(--space-2) var(--space-4); border: var(--border-width) solid var(--color-border); border-radius: var(--radius-pill); background: var(--color-surface); text-align: start; overflow-wrap: anywhere; cursor: pointer; }
.step-sheet__chip:active:not([aria-disabled="true"]) { background: var(--color-hover); }
.step-sheet__chip[aria-disabled="true"] { opacity: 0.5; cursor: not-allowed; }
.step-sheet__chip:focus-visible { outline: none; border-color: var(--color-accent); box-shadow: var(--focus-ring); }
.step-sheet__row { display: flex; gap: var(--space-2); }
.step-sheet__field { flex: 1; min-width: 0; min-height: 2.75rem; }
.step-sheet :deep(.button) { min-height: 2.75rem; }
</style>
