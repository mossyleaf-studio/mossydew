import type { Ref } from 'vue';
import type { Mystery } from '../../domain/mysteries/investigation.ts';
import type { Notes } from '../../domain/mysteries/notes.ts';
import { useApi } from '../useApi.ts';

const api = useApi();
const url = '/api/mystery';

export const loadMystery = (target: Ref<Mystery | null>) => api.load(url, target);
export const openInvestigation = () => api.post(`${url}/investigations`);
export const saveNotes = (id: string, notes: Notes) => api.put(`${url}/investigations/${id}/notes`, notes);
export const accuseSuspect = (id: string, placements: Notes['placements'], murderer: number) =>
    api.post(`${url}/investigations/${id}/accusation`, { placements, murderer });
