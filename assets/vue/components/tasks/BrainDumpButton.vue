<script lang="ts">
import type { Task } from '../../tasks/task.ts';
import { ref } from 'vue';

const draft = ref('');
</script>

<script setup lang="ts">
import { computed, nextTick, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { DialogClose } from 'reka-ui';
import { Brain } from '../../icons.ts';
import BaseButton from '../ui/BaseButton.vue';
import BaseModal from '../ui/BaseModal.vue';
import FieldError from '../ui/FieldError.vue';
import { ApiError, useApi } from '../../composables/useApi.ts';
import { useSelection } from '../../composables/useSelection.ts';

defineProps<{
    header?: boolean;
}>();

const { t } = useI18n();
const api = useApi();
const router = useRouter();
const selection = useSelection();

const open = ref(false);
const saving = ref(false);
const error = ref<string | null>(null);
const saved = ref<Task[] | null>(null);
const sortNowButton = ref<InstanceType<typeof BaseButton> | null>(null);
const formId = useId();

const count = computed(() => draft.value.split(/\r\n|\r|\n/).filter((line) => line.trim() !== '').length);

watch(open, (value) => {
    if (!value) {
        saved.value = null;
        error.value = null;
    }
});

async function save() {
    if (!count.value || saving.value) return;
    saving.value = true;
    error.value = null;
    try {
        saved.value = await api.post<Task[]>('/api/tasks/brain-dump', { text: draft.value });
        draft.value = '';
        await nextTick();
        sortNowButton.value?.$el.focus();
    } catch (failure) {
        error.value = failure instanceof ApiError ? failure.fieldErrors['text'] ?? failure.message : (failure as Error).message;
    } finally {
        saving.value = false;
    }
}

function sortNow() {
    if (!saved.value) return;
    const ids = saved.value.map((task) => task.id);
    open.value = false;
    router.push({ name: 'inbox-sort', state: { ids } });
}
</script>

<template>
    <BaseButton v-if="header || !selection.selecting.value" :variant="header ? 'secondary' : 'primary'" :class="['brain-dump', header ? 'brain-dump--header' : 'brain-dump--floating']" :data-test="header ? undefined : 'brain-dump'" :data-wide-only="header || undefined" @click="open = true">
        <Brain :size="header ? '1rem' : '1.25rem'" aria-hidden="true" />{{ t('inbox.brainDump.button') }}
    </BaseButton>
    <BaseModal v-model:open="open" :title="t('inbox.brainDump.title')" :locked="saving">
        <p v-if="saved">{{ t('inbox.brainDump.saved', saved.length) }}</p>
        <form v-else :id="formId" class="brain-dump__form" @submit.prevent="save">
            <p class="brain-dump__intro">{{ t('inbox.brainDump.intro') }}</p>
            <textarea
                v-model="draft"
                class="control brain-dump__text"
                :aria-label="t('inbox.brainDump.label')"
                :placeholder="t('inbox.brainDump.placeholder')"
                rows="10"
                :readonly="saving"
                autocapitalize="sentences"
                spellcheck="true"
                enterkeyhint="enter"
                @keydown.enter.meta.prevent="save"
                @keydown.enter.ctrl.prevent="save"
            />
            <FieldError v-if="error">{{ error }}</FieldError>
        </form>
        <template #footer>
            <template v-if="saved">
                <BaseButton variant="secondary" @click="open = false">{{ t('inbox.brainDump.later') }}</BaseButton>
                <BaseButton ref="sortNowButton" @click="sortNow">{{ t('inbox.brainDump.sortNow', saved.length) }}</BaseButton>
            </template>
            <template v-else>
                <DialogClose as-child><BaseButton variant="ghost" :disabled="saving">{{ t('common.cancel') }}</BaseButton></DialogClose>
                <BaseButton type="submit" :form="formId" :disabled="!count" :loading="saving">{{ t('inbox.brainDump.save', count) }}</BaseButton>
            </template>
        </template>
    </BaseModal>
</template>

<style scoped>
.brain-dump--floating.button {
    position: sticky;
    bottom: calc(var(--space-4) + env(safe-area-inset-bottom));
    z-index: var(--z-floating);
    align-self: flex-end;
    min-height: 3.5rem;
    padding-inline: var(--space-5);
    border-radius: var(--radius-pill);
    box-shadow: var(--shadow);
    transition: transform 120ms ease-out;
}
.brain-dump--floating.button:active:not([aria-disabled="true"]) { transform: scale(0.97); box-shadow: var(--shadow); }
.brain-dump--floating.button:focus-visible { outline: none; box-shadow: var(--shadow), var(--focus-ring); }
.brain-dump__form { display: flex; flex-direction: column; gap: var(--space-3); }
.brain-dump__intro { color: var(--color-muted); }
.brain-dump__text { min-height: 14rem; font-size: 1.125rem; resize: vertical; }

@media (max-width: 48rem) {
    .brain-dump--floating.button { bottom: calc(var(--tab-bar-height) + var(--space-2)); }
    .brain-dump--header.button { display: none; }
}

@media (min-width: 48.0625rem) {
    .brain-dump--floating.button { display: none; }
}

@media (prefers-reduced-motion: reduce) {
    .brain-dump--floating.button { transition: none; }
}
</style>
