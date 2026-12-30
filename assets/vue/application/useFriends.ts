import { ref } from 'vue';
import { useLoad } from './useLoad.ts';
import { useToast } from './useToast.ts';
import { describeError } from './describeError.ts';
import { ApiError } from '../infrastructure/apiShapes.ts';
import { createGoal, createInvite, leaveGoal, loadFriends, reloadFriends, removeFriend } from '../infrastructure/api/social.ts';
import { t } from '../i18n/index.ts';
import type { Friend, FriendList } from '../domain/social/friend.ts';
import type { Goal } from '../domain/social/goal.ts';

export function useFriends() {
    const toast = useToast();
    const page = ref<FriendList | null>(null);
    const invite = ref<string | null>(null);
    useLoad(loadFriends, page);

    async function create() {
        try {
            const { token } = await createInvite();
            invite.value = `${window.location.origin}/friends/join/${token}`;
        } catch (error) {
            toast.error(describeError(error));
        }
    }

    async function leave(goal: Goal) {
        try {
            await leaveGoal(goal.id);
            toast.success(t('friends.goals.left', { title: goal.title }));
        } catch (error) {
            toast.error(describeError(error));
            if (error instanceof ApiError && error.status === 404) await reloadFriends().catch(() => {});
        }
    }

    async function remove(friend: Friend) {
        try {
            await removeFriend(friend.id);
            toast.success(t('friends.removed', { name: friend.displayName }));
        } catch (error) {
            toast.error(describeError(error));
        }
    }

    return { page, invite, createInvite: create, leave, remove, createGoal };
}
