<script setup lang="ts">
import { nextTick, ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { DialogClose } from 'reka-ui';
import { Brain } from '../../icons.ts';
import BaseButton from '../ui/BaseButton.vue';
import BaseModal from '../ui/BaseModal.vue';
import FieldError from '../ui/FieldError.vue';
import { useBrainDump } from '../../../application/useBrainDump.ts';
import { useSelection } from '../../../application/useSelection.ts';

defineProps<{
    header?: boolean;
}>();

const { t } = useI18n();
const router = useRouter();
const selection = useSelection();

const { draft, count, open, saving, error, saved, save } = useBrainDump();
const sortNowButton = ref<InstanceType<typeof BaseButton> | null>(null);
const formId = useId();

async function submit() {
    if (!await save()) return;
    await nextTick();
    sortNowButton.value?.$el.focus();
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
        <form v-else :id="formId" class="brain-dump__form" @submit.prevent="submit">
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
                @keydown.enter.meta.prevent="submit"
                @keydown.enter.ctrl.prevent="submit"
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
