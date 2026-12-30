import type { Ref } from 'vue';
import { useApi } from '../useApi.ts';
import type { FacilityId } from '../../domain/greenhouse/facility.ts';
import type { Expedition, Greenhouse } from '../../domain/greenhouse/greenhouse.ts';
import type { Herbarium } from '../../domain/herbarium/herbarium.ts';
import type { Achievement } from '../../domain/player/achievement.ts';
import type { Player } from '../../domain/player/player.ts';
import type { Statistics } from '../../domain/stats/statistics.ts';

const api = useApi();

export const loadGreenhouse = (target: Ref<Greenhouse | null>) => api.load('/api/greenhouse', target);
export const plantPot = (pot: number, species: string) => api.put(`/api/greenhouse/pots/${pot}`, { species });
export const unplantPot = (pot: number) => api.del(`/api/greenhouse/pots/${pot}`);
export const upgradeFacility = (id: FacilityId, level: number) => api.post(`/api/greenhouse/facilities/${id}/upgrade`, { level });
export const launchExpedition = () => api.post<Expedition>('/api/greenhouse/expeditions');
export const loadHerbarium = (target: Ref<Herbarium | null>) => api.load('/api/herbarium', target);
export const loadAchievements = (target: Ref<Achievement[] | null>) => api.load('/api/achievements', target);
export const markAchievementsSeen = () => api.post('/api/achievements/seen');
export const loadStatistics = (target: Ref<Statistics | null>) => api.load('/api/stats', target);
export const loadPlayer = (target: Ref<Player | null>) => api.load('/api/player', target);
