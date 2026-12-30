<script setup lang="ts">
import type { Task } from '../../../domain/tasks/task.ts';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { Sun } from '../../icons.ts';
import BaseButton from '../ui/BaseButton.vue';
import { useDates } from '../../../application/useDates.ts';
import { useProjects } from '../../../application/useProjects.ts';
import { dueText } from '../../../domain/focus/due.ts';
import { pickReason } from '../../../domain/tasks/todayPick.ts';

const props = defineProps<{
    task: Task;
    today: string;
    busy?: boolean;
}>();
const emit = defineEmits<{ today: []; skip: [] }>();

const OWN: Partial<Record<ReturnType<typeof pickReason>, string>> = { inbox: 'today.pick.reason.inbox', eliminate: 'today.pick.reason.eliminate', unsorted: 'today.pick.reason.unsorted' };

const { t } = useI18n();
const dates = useDates();
const projects = useProjects();
const todayButton = ref<InstanceType<typeof BaseButton> | null>(null);
defineExpose({ today: todayButton });
const announcement = ref('');

const project = computed(() => props.task.projectId ? projects.byId.value.get(props.task.projectId) : undefined);
const reason = computed(() => {
    const kind = pickReason(props.task, props.today);
    if (kind !== 'due' || !props.task.dueOn) return t(OWN[kind] ?? `today.next.reason.${kind}`);
    return dueText(props.task.dueOn, props.today, t, dates);
});

watch(() => props.task.id, (id, before) => {
    if (before) announcement.value = t('today.pick.announce', { title: props.task.title });
});
</script>

<template>
    <section class="today-pick" aria-labelledby="today-pick-title">
        <h2 id="today-pick-title" class="visually-hidden">{{ t('today.pick.title') }}</h2>
        <Transition name="today-pick" mode="out-in">
            <div :key="task.id" class="today-pick__text">
                <p class="today-pick__context">
                    <span class="today-pick__dot" :style="{ '--tone': project ? `var(--project-${project.color})` : 'var(--color-subtle)' }" aria-hidden="true" />
                    {{ task.projectId ? project?.name ?? t('allTasks.unknownProject') : t('nav.inbox') }}
                </p>
                <p class="today-pick__title">{{ task.title }}</p>
                <p class="today-pick__reason">{{ reason }}</p>
            </div>
        </Transition>
        <div class="today-pick__actions">
            <BaseButton ref="todayButton" class="today-pick__today" :loading="busy" :disabled="busy" :aria-label="t('today.pick.todayLabel', { title: task.title })" @click="emit('today')"><Sun size="1.125rem" aria-hidden="true" />{{ t('tasks.plan.today') }}</BaseButton>
            <BaseButton variant="ghost" :disabled="busy" @click="emit('skip')">{{ t('today.pick.notNow') }}</BaseButton>
        </div>
        <p class="visually-hidden" aria-live="polite">{{ announcement }}</p>
    </section>
</template>

<style scoped>
.today-pick { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-5); border: var(--border-width) solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); }
.today-pick__text { display: flex; flex-direction: column; gap: var(--space-2); }
.today-pick__context { display: flex; align-items: center; gap: var(--space-2); margin: 0; color: var(--color-muted); overflow-wrap: anywhere; }
.today-pick__dot { flex-shrink: 0; width: 0.625rem; height: 0.625rem; border-radius: 50%; background: var(--tone); }
.today-pick__title { margin: 0; font-family: var(--font-display); font-weight: var(--font-display-weight); font-size: 1.75rem; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.today-pick__reason { margin: 0; color: var(--color-muted); }
.today-pick__actions { display: flex; flex-wrap: wrap; gap: var(--space-3); }
.today-pick__actions :deep(.button) { min-height: 3rem; }
.today-pick__today { flex: 1; }
.today-pick-enter-active, .today-pick-leave-active { transition: opacity 150ms ease-out; }
.today-pick-enter-from, .today-pick-leave-to { opacity: 0; }
@media (max-width: 30rem) {
    .today-pick__actions > * { flex: 1; }
}
</style>
