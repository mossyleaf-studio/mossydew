<script setup lang="ts">
import type { Task } from '../../../domain/tasks/task.ts';
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseModal from '../ui/BaseModal.vue';
import { useFreshStart, type FreshStart } from '../../../application/useFreshStart.ts';

const props = defineProps<{
    tasks: readonly Task[];
}>();
const open = defineModel<boolean>('open', { required: true });
const running = defineModel<boolean>('running', { default: false });

const { t } = useI18n();
const { start } = useFreshStart(running);

const count = ref(props.tasks.length);
watch(() => props.tasks.length, (n) => {
    if (n) count.value = n;
    else open.value = false;
});

const OPTIONS = ['today', 'spread', 'unplan'] as const;

const choose = (option: FreshStart) => start(option, props.tasks, () => { open.value = false; });
</script>

<template>
    <BaseModal v-model:open="open" :title="t('today.adhd.freshStart')">
        <p class="fresh-start__intro">{{ t('today.adhd.intro', count) }}</p>
        <div class="fresh-start__options">
            <button v-for="option in OPTIONS" :key="option" type="button" class="option-card fresh-start__option" @click="choose(option)">
                <span class="option-card__title">{{ t(`today.adhd.options.${option}.title`, count) }}</span>
                <span class="option-card__hint">{{ t(`today.adhd.options.${option}.hint`, count) }}</span>
            </button>
        </div>
    </BaseModal>
</template>

<style scoped>
.fresh-start__intro { color: var(--color-muted); }
.fresh-start__options { display: flex; flex-direction: column; gap: var(--space-2); margin-top: var(--space-3); }
</style>
