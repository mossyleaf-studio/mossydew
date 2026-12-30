<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import LoadFailure from './LoadFailure.vue';
import { failedLoads, pageLoads } from '../../../application/useLoad.ts';

const { t } = useI18n();
const failed = computed(failedLoads);
const title = computed(() => t(failed.value.some((load) => pageLoads.has(load)) ? 'common.loadFailed' : 'common.partLoadFailed'));
const retry = () => failed.value.forEach((load) => load.retry());
</script>

<template>
    <LoadFailure v-if="failed.length" :title="title" :hint="failed[0]?.failure ?? null" :loading="failed.some((load) => load.loading)" @retry="retry" />
</template>
