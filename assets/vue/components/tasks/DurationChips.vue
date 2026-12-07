<script setup>
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { ESTIMATES, durationLabel } from '../../tasks/estimates.js';

const model = defineModel({ type: [Number, null], default: null });
defineProps({ label: { type: String, required: true } });

const { t } = useI18n();
</script>

<template>
    <ToggleGroupRoot type="single" :model-value="model === null ? '' : String(model)" :aria-label="label" class="duration-chips" @update:model-value="(value) => (model = value ? Number(value) : null)">
        <ToggleGroupItem v-for="minutes in ESTIMATES" :key="minutes" :value="String(minutes)" class="duration-chips__chip">{{ durationLabel(minutes, t) }}</ToggleGroupItem>
    </ToggleGroupRoot>
</template>

<style scoped>
.duration-chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.duration-chips__chip {
    min-height: 2.75rem;
    padding: var(--space-1) var(--space-4);
    border: var(--border-width) solid var(--color-border-strong);
    border-radius: var(--radius-pill);
    background: var(--color-surface);
    color: var(--color-ink);
    font-size: var(--font-size-md);
    cursor: pointer;
    transition: border-color var(--transition), background var(--transition);
}
.duration-chips__chip:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.duration-chips__chip[data-state="on"] { border-color: var(--color-accent); background: var(--color-accent-soft); font-weight: 600; }
</style>
