import { useApi } from '../useApi.ts';
import type { Target } from '../apiShapes.ts';
import type { Friend, FriendList, Invitation, InviteToken } from '../../domain/social/friend.ts';
import type { NewGoal } from '../../domain/social/goal.ts';

const api = useApi();

export const loadFriends = (target: Target<FriendList | null>) => api.load('/api/friends', target);

export const reloadFriends = () => api.reload('/api/friends');

export const createInvite = () => api.post<InviteToken>('/api/friends/invites');

export const readInvite = (token: string) => api.get<Invitation>(`/api/friends/invites/${token}`);

export const acceptInvite = (token: string) => api.post<Pick<Friend, 'displayName'>>(`/api/friends/invites/${token}/accept`);

export const removeFriend = (id: string) => api.del(`/api/friends/${id}`);

export const createGoal = (goal: NewGoal) => api.post('/api/goals', goal);

export const leaveGoal = (id: string) => api.post(`/api/goals/${id}/leave`);
