import { computed, ref, shallowRef } from 'vue';
import { createProject, deleteProject, editProject, loadProjects, reloadProjects, reorderProjects } from '../infrastructure/api/projects.ts';
import { useToast } from './useToast.ts';
import { sharedLoad } from './useLoad.ts';
import { describeError } from './describeError.ts';
import type { Project } from '../domain/projects/project.ts';

const loaded = ref<Project[] | null>(null);
const wanted = shallowRef<string[] | null>(null);
const idsOf = (list: Project[]) => list.map((project) => project.id);

function inOrder(list: Project[], ids: string[]) {
    const rank = new Map(ids.map((id, index) => [id, index]));
    return [...list].sort((a, b) => (rank.get(a.id) ?? ids.length) - (rank.get(b.id) ?? ids.length));
}

const projects = computed({
    get: () => (wanted.value ? inOrder(loaded.value ?? [], wanted.value) : loaded.value ?? []),
    set: (list: Project[]) => {
        if (wanted.value) wanted.value = idsOf(list);
        else loaded.value = list;
    },
});
const known = computed(() => loaded.value !== null);
const shared = sharedLoad(loadProjects, loaded);

export function useProjects() {
    const toast = useToast();

    async function reorder(ids: string[]) {
        const saving = wanted.value !== null;
        wanted.value = ids;
        if (saving) return;
        let sent: string[];
        let failure: unknown;
        do {
            sent = wanted.value ?? ids;
            failure = null;
            await reorderProjects(sent).catch((error: unknown) => { failure = error; });
        } while (wanted.value !== sent);
        if (!failure && loaded.value) loaded.value = projects.value;
        wanted.value = null;
        if (!failure) return;
        toast.error(describeError(failure));
        await shared.retry();
    }

    return {
        projects,
        known,
        byId: computed(() => new Map(projects.value.map((project) => [project.id, project]))),
        load: () => shared.retry(),
        reload: reloadProjects,
        create: createProject,
        edit: editProject,
        remove: deleteProject,
        reorder,
    };
}
