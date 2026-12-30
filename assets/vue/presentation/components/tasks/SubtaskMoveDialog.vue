<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import BaseModal from '../ui/BaseModal.vue';
import { useSubtaskQuestion } from '../../../application/useSubtaskQuestion.ts';

const { t } = useI18n();
const question = useSubtaskQuestion();

const open = computed({
    get: () => question.state.parents.length > 0,
    set: (value) => {
        if (!value) question.answer(null);
    },
});

const body = computed(() => {
    const { parents } = question.state;
    const [first] = parents;
    return parents.length === 1 && first ? t('tasks.subtasks.move.one', { title: first.title }) : t('tasks.subtasks.move.many', { count: parents.length });
});
</script>

<template>
    <BaseModal v-model:open="open" :title="t('tasks.subtasks.move.title')">
        <p class="subtask-move__body">{{ body }}</p>
        <template #footer>
            <BaseButton variant="secondary" @click="question.answer(false)">{{ t('tasks.subtasks.move.only') }}</BaseButton>
            <BaseButton @click="question.answer(true)">{{ t('tasks.subtasks.move.all') }}</BaseButton>
        </template>
    </BaseModal>
</template>

<style scoped>
.subtask-move__body { margin: 0; color: var(--color-ink); }
</style>
