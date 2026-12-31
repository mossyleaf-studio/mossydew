import type { Ref } from 'vue';
import { useApi } from '../useApi.ts';
import type { Changelog } from '../../domain/changelog/changelog.ts';

const api = useApi();

export const loadChangelog = (target: Ref<Changelog | null>) => api.load('/api/changelog', target);
