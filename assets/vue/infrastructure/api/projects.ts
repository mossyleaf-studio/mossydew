import type { Ref } from 'vue';
import type { Project } from '../../domain/projects/project.ts';
import type { Task } from '../../domain/tasks/task.ts';
import { useApi } from '../useApi.ts';

const api = useApi();

export const loadProjects = (target: Ref<Project[] | null>) => api.load('/api/projects', target);
export const reloadProjects = () => api.reload<Project[]>('/api/projects');
export const loadProjectTasks = (id: string, target: Ref<Task[] | null>, staleFailed: (error: unknown) => void) => api.load(`/api/projects/${encodeURIComponent(id)}/tasks`, target, staleFailed);
export const createProject = (payload: Pick<Project, 'name' | 'color'>) => api.post<Project>('/api/projects', payload);
export const editProject = (id: string, payload: Partial<Pick<Project, 'name' | 'color'>>) => api.patch<Project>(`/api/projects/${id}`, payload);
export const deleteProject = (id: string) => api.del(`/api/projects/${id}`);
export const reorderProjects = (ids: string[]) => api.put('/api/projects/order', { ids });
