import { reactive } from 'vue';

export const pendingDeletes = reactive(new Set<string>());
