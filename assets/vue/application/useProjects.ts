import { computed, ref } from 'vue';
import { useApi } from '../infrastructure/useApi.ts';
import { useToast } from './useToast.ts';
import { sharedLoad } from './useLoad.ts';

export interface Project {
    id: string;
    name: string;
    color: string;
    openTasks: number;
}

const loaded = ref<Project[] | null>(null);
const projects = computed({ get: () => loaded.value ?? [], set: (list: Project[]) => { loaded.value = list; } });
const known = computed(() => loaded.value !== null);
const shared = sharedLoad('/api/projects', loaded);

export function useProjects() {
    const api = useApi();
    const toast = useToast();

    async function reorder(ids: string[]) {
        const byId = new Map(projects.value.map((project) => [project.id, project]));
        projects.value = [...ids.flatMap((id) => byId.get(id) ?? []), ...projects.value.filter((project) => !ids.includes(project.id))];
        try {
            await api.put('/api/projects/order', { ids });
        } catch (error) {
            toast.error((error as Error).message);
            await shared.retry();
        }
    }

    return {
        projects,
        known,
        byId: computed(() => new Map(projects.value.map((project) => [project.id, project]))),
        load: () => shared.retry(),
        reload: () => api.reload<Project[]>('/api/projects'),
        create: (payload: Pick<Project, 'name' | 'color'>) => api.post<Project>('/api/projects', payload),
        edit: (id: string, payload: Partial<Pick<Project, 'name' | 'color'>>) => api.patch<Project>(`/api/projects/${id}`, payload),
        remove: (id: string) => api.del(`/api/projects/${id}`),
        reorder,
    };
}
