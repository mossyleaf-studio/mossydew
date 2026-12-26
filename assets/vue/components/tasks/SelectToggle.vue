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
    <BaseButton v-if="available" variant="ghost" class="select-toggle" @click="selection.selecting.value ? selection.clear() : selection.start()">{{ t(selection.selecting.value ? 'common.cancel' : 'tasks.menu.select') }}</BaseButton>
</template>

<style scoped>
.select-toggle.button { min-height: 2.75rem; }
</style>
