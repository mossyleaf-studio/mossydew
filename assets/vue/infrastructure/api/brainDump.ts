import type { Task } from '../../domain/tasks/task.ts';
import { useApi } from '../useApi.ts';

const api = useApi();

export const saveBrainDump = (text: string) => api.post<Task[]>('/api/tasks/brain-dump', { text });
