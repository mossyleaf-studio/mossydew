import type { Ref } from 'vue';
import type { DoneView, UpcomingView } from '../../domain/tasks/views.ts';
import { useApi } from '../useApi.ts';

const api = useApi();

export const loadUpcoming = (target: Ref<UpcomingView | null>, from: string | null = null) => api.load(from ? `/api/tasks/upcoming?from=${encodeURIComponent(from)}` : '/api/tasks/upcoming', target);
export const loadDone = (target: Ref<DoneView | null>, before: string | null = null) => api.load(before ? `/api/tasks/done?before=${before}` : '/api/tasks/done', target);
