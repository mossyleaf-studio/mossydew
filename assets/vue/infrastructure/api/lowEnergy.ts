import { useApi } from '../useApi.ts';

const api = useApi();

export const saveLowEnergy = (on: boolean) => api.put('/api/me/low-energy', { on });
