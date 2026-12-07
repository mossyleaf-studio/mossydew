<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { Sunrise } from '../../icons.js';
import BaseButton from '../ui/BaseButton.vue';
import { useDates } from '../../composables/useDates.js';
import { useProjects } from '../../composables/useProjects.js';
import { useTaskActions } from '../../composables/useTaskActions.js';
import { dueWords } from '../../focus/due.js';
import { durationWords } from '../../tasks/estimates.js';

const props = defineProps({
    entry: { type: Object, required: true },
    today: { type: String, required: true },
    swappable: { type: Boolean, default: false },
    listed: { type: Array, required: true },
});
const emit = defineEmits(['swap']);

const { t } = useI18n();
const router = useRouter();
const dates = useDates();
const projects = useProjects();
const actions = useTaskActions();
const busy = ref(null);
const doneButton = ref(null);
const tomorrowButton = ref(null);
const startButton = ref(null);
defineExpose({ start: startButton });
const announcement = ref('');

const task = computed(() => props.entry.task);
const head = computed(() => props.listed.find((each) => each.id === task.value.parentId) ?? task.value);
const project = computed(() => projects.byId.value.get(task.value.projectId));
const reason = computed(() => {
    if (props.entry.reason === 'small') return task.value.estimateMinutes ? t('today.next.reason.small', { duration: durationWords(task.value.estimateMinutes, t) }) : t('today.next.reason.smallStep');
    if (props.entry.reason !== 'due') return t(`today.next.reason.${props.entry.reason}`);
    const due = dueWords(props.entry.dueOn, props.today);
    return t(`focus.due.${due.key}`, { count: due.count, day: due.format && dates[due.format](props.entry.dueOn) });
});

watch(() => task.value.id, (id, before) => {
    if (before) announcement.value = t('today.next.announce', { title: task.value.title });
});

async function run(kind, button, action) {
    const el = button.value?.$el;
    const hadFocus = document.activeElement === el;
    busy.value = kind;
    await action();
    busy.value = null;
    await nextTick();
    if (hadFocus && el?.isConnected) el.focus({ preventScroll: true });
}

const done = () => run('done', doneButton, () => actions.complete(task.value));
const tomorrow = () => run('tomorrow', tomorrowButton, () => actions.postpone(head.value, props.listed));
</script>

<template>
    <section class="next-up" aria-labelledby="next-up-title">
        <h2 id="next-up-title" class="visually-hidden">{{ t('today.next.title') }}</h2>
        <Transition name="next-up" mode="out-in">
            <div :key="task.id" class="next-up__text">
                <p v-if="task.parentId" class="next-up__context">{{ t('focus.stepOf', { title: task.parentTitle }) }}</p>
                <p v-else class="next-up__context">
                    <span class="next-up__dot" :style="{ '--tone': project ? `var(--project-${project.color})` : 'var(--color-subtle)' }" aria-hidden="true" />
                    {{ project?.name ?? t('nav.inbox') }}
                </p>
                <p class="next-up__title">{{ task.title }}</p>
                <p class="next-up__reason">{{ reason }}</p>
            </div>
        </Transition>
        <div class="next-up__actions">
            <BaseButton ref="startButton" class="next-up__start" :disabled="busy !== null" @click="router.push({ name: 'focus', params: { id: task.id } })">{{ t('today.next.start') }}</BaseButton>
            <BaseButton ref="doneButton" variant="secondary" :loading="busy === 'done'" :disabled="busy !== null" @click="done">{{ t(task.parentId ? 'focus.stepDone' : 'today.next.done') }}</BaseButton>
            <BaseButton ref="tomorrowButton" variant="ghost" :loading="busy === 'tomorrow'" :disabled="busy !== null" :aria-label="t('today.budget.moveLabel', { title: head.title })" @click="tomorrow"><Sunrise size="1.125rem" aria-hidden="true" />{{ t('tasks.plan.tomorrow') }}</BaseButton>
            <BaseButton v-if="swappable" variant="ghost" :disabled="busy !== null" :aria-label="t('today.next.swapLabel')" @click="emit('swap')">{{ t('today.next.swap') }}</BaseButton>
        </div>
        <p class="visually-hidden" aria-live="polite">{{ announcement }}</p>
    </section>
</template>

<style scoped>
.next-up { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-5); border: var(--border-width) solid var(--color-border); border-radius: var(--radius); background: var(--color-surface); }
.next-up__text { display: flex; flex-direction: column; gap: var(--space-2); }
.next-up__context { display: flex; align-items: center; gap: var(--space-2); margin: 0; color: var(--color-muted); overflow-wrap: anywhere; }
.next-up__dot { flex-shrink: 0; width: 0.625rem; height: 0.625rem; border-radius: 50%; background: var(--tone); }
.next-up__title { margin: 0; font-family: var(--font-display); font-weight: var(--font-display-weight); font-size: 1.75rem; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.next-up__reason { margin: 0; color: var(--color-muted); }
.next-up__actions { display: flex; flex-wrap: wrap; gap: var(--space-3); }
.next-up__actions :deep(.button) { min-height: 3rem; }
.next-up__start { flex: 1; }
.next-up-enter-active, .next-up-leave-active { transition: opacity 150ms ease-out; }
.next-up-enter-from, .next-up-leave-to { opacity: 0; }
@media (max-width: 30rem) {
    .next-up__start { flex-basis: 100%; }
    .next-up__actions > :not(.next-up__start) { flex: 1; }
}
</style>
