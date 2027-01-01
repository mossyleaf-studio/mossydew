import type { Ref } from 'vue';
import type { Completion } from '../../domain/player/completion.ts';
import type { Quadrant, Task } from '../../domain/tasks/task.ts';
import type { TodayView } from '../../domain/tasks/views.ts';
import { useApi } from '../useApi.ts';

type Id = Pick<Task, 'id'>;

const api = useApi();

export const loadTask = (id: string, target: Ref<Task | null>, staleFailed?: () => void) => api.load(`/api/tasks/${id}`, target, staleFailed);
export const loadSubtasks = (id: string, target: Ref<Task[] | null>) => api.load(`/api/tasks/${id}/subtasks`, target);
export const loadToday = (target: Ref<TodayView | null>) => api.load('/api/tasks/today', target);
export const loadInbox = (target: Ref<Task[] | null>) => api.load('/api/tasks/inbox', target);
export const loadMatrix = (target: Ref<Task[] | null>) => api.load('/api/matrix', target);
export const reloadInbox = () => api.reload('/api/tasks/inbox');
export const reloadMatrix = () => api.reload('/api/matrix');

export const freshSubtasks = (id: string) => api.get<Task[]>(`/api/tasks/${id}/subtasks`);
export const freshToday = () => api.get<TodayView>('/api/tasks/today');

export const createTask = (payload: object) => api.post('/api/tasks', payload);
export const editTask = (task: Id, payload: object) => api.patch<Task>(`/api/tasks/${task.id}`, payload);
export const deleteTask = (task: Id) => api.del(`/api/tasks/${task.id}`);
export const completeTask = (task: Id, held: boolean) => api.post<Completion>(`/api/tasks/${task.id}/complete`, {}, { held });
export const reopenTask = (task: Id) => api.post(`/api/tasks/${task.id}/reopen`);
export const planTask = (task: Id, payload: object) => api.post(`/api/tasks/${task.id}/plan`, payload);
export const estimateTask = (task: Id, minutes: number | null) => api.post<Task>(`/api/tasks/${task.id}/estimate`, { minutes });
export const classifyTask = (task: Id, quadrant: Quadrant | null, withSubtasks?: boolean) => api.post<Task>(`/api/tasks/${task.id}/classify`, { quadrant, withSubtasks });
export const reorderQuadrant = (quadrant: Quadrant, ids: string[], withSubtasks: boolean) => api.put(`/api/matrix/${quadrant}/order`, { ids, withSubtasks });
export const addSubtask = (parent: Id, title: string) => api.post(`/api/tasks/${parent.id}/subtasks`, { title });
export const moveUnder = (task: Id, parentId: string | null) => api.post(`/api/tasks/${task.id}/parent`, { parentId });
export const planOverdueToday = () => api.post('/api/tasks/overdue/plan-today');
export const spreadEarlierTasks = () => api.post('/api/tasks/earlier/spread');
export const wrapUpToday = () => api.post<{ date: string; ids: string[] }>('/api/tasks/today/wrap-up');
