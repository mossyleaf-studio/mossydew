import { useApi } from '../useApi.ts';
import type { Target } from '../apiShapes.ts';
import type { ApiToken, CreatedApiToken } from '../../domain/settings/apiToken.ts';
import type { Backup, ImportReport } from '../../domain/settings/backup.ts';
import type { Settings } from '../../domain/settings/settings.ts';

const api = useApi();

export const patchSettings = (changes: Partial<Settings>) => api.patch('/api/me/settings', changes);

export const loadTokens = (target: Target<ApiToken[] | null>) => api.load('/api/tokens', target);

export const createToken = (name: string) => api.post<CreatedApiToken>('/api/tokens', { name });

export const revokeToken = (id: string) => api.del(`/api/tokens/${id}`);

export const importSuperProductivity = (backup: Backup) => api.post<ImportReport>('/api/imports/super-productivity', backup);
