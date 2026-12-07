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
        <ToggleGroupItem v-for="minutes in ESTIMATES" :key="minutes" :value="String(minutes)" class="chip duration-chips__chip">{{ durationLabel(minutes, t) }}</ToggleGroupItem>
    </ToggleGroupRoot>
</template>

<style scoped>
.duration-chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
</style>
