<script setup>
import { watch } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseButton from '../ui/BaseButton.vue';
import { useSelection } from '../../composables/useSelection.js';

const props = defineProps({ available: { type: Boolean, required: true } });
const { t } = useI18n();
const selection = useSelection();

watch(() => props.available, (on) => {
    if (!on) selection.clear();
});
</script>

<template>
    <BaseButton v-if="available" variant="ghost" class="select-toggle" @click="selection.selecting.value ? selection.clear() : selection.start()">
        <span class="select-toggle__label" :class="{ 'select-toggle__label--hidden': selection.selecting.value }">{{ t('tasks.menu.select') }}</span>
        <span class="select-toggle__label" :class="{ 'select-toggle__label--hidden': !selection.selecting.value }">{{ t('common.cancel') }}</span>
    </BaseButton>
</template>

<style scoped>
.select-toggle.button { display: inline-grid; justify-items: center; min-height: 2.75rem; }
.select-toggle__label { grid-area: 1 / 1; }
.select-toggle__label--hidden { visibility: hidden; }
</style>
