<script setup lang="ts">
import LoadFailure from './LoadFailure.vue';
import { sharedFailed, type Load } from '../../../application/useLoad.ts';

defineProps<{
    load: Load;
    title: string;
    retryLabel?: string;
}>();
</script>

<template>
    <LoadFailure v-if="load.failure && !sharedFailed" :title="title" :hint="load.failure" :loading="load.loading" :retry-label="retryLabel" @retry="load.retry" />
</template>
