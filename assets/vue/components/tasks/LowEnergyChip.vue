<script setup lang="ts">
import { ref } from 'vue';
import { Toggle } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import { Check } from '../../icons.ts';
import { useApi } from '../../composables/useApi.ts';
import { useToast } from '../../composables/useToast.ts';

const model = defineModel<boolean>({ required: true });
const { t } = useI18n();
const busy = ref(false);

async function choose(on: boolean) {
    if (busy.value) return;
    const previous = model.value;
    model.value = on;
    busy.value = true;
    try {
        await useApi().put('/api/me/low-energy', { on });
    } catch (error) {
        model.value = previous;
        useToast().error((error as Error).message);
    } finally {
        busy.value = false;
    }
}
</script>

<template>
    <Toggle :model-value="model" :aria-disabled="busy || undefined" class="low-energy" @update:model-value="choose"><Check v-if="model" size="1rem" aria-hidden="true" />{{ t('today.lowEnergy.chip') }}</Toggle>
</template>

<style scoped>
.low-energy {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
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
.low-energy:focus-visible { outline: none; box-shadow: var(--focus-ring); }
.low-energy[data-state="on"] { border-color: var(--color-accent); background: var(--color-accent-soft); font-weight: 600; }
</style>
