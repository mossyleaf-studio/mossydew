import { ref } from 'vue';
import { loadChangelog } from '../infrastructure/api/changelog.ts';
import { useLoad } from './useLoad.ts';
import type { Changelog } from '../domain/changelog/changelog.ts';

export function useChangelog() {
    const changelog = ref<Changelog | null>(null);
    useLoad(loadChangelog, changelog);

    return { changelog };
}
