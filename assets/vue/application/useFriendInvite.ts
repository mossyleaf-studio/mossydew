import { ref } from 'vue';
import { useRequest } from './useLoad.ts';
import { useToast } from './useToast.ts';
import { describeError } from './describeError.ts';
import { ApiError } from '../infrastructure/apiShapes.ts';
import { acceptInvite, readInvite } from '../infrastructure/api/social.ts';
import { t } from '../i18n/index.ts';
import type { Invitation } from '../domain/social/friend.ts';

export function useFriendInvite(token: string) {
    const toast = useToast();
    const invitation = ref<Invitation | null>(null);
    const problem = ref<string | null>(null);
    const accepting = ref(false);

    const load = useRequest(async () => {
        try {
            await readInvite(token).then((found) => { invitation.value = found; });
        } catch (error) {
            if (!(error instanceof ApiError) || error.status === 0 || error.status >= 500) throw error;
            problem.value = describeError(error);
        }
    }, () => invitation.value !== null || problem.value !== null);

    if (/^[0-9a-f]{48}$/.test(token)) void load.retry();
    else problem.value = t('friends.join.broken');

    async function accept() {
        accepting.value = true;
        try {
            const friend = await acceptInvite(token);
            toast.success(t('friends.join.accepted', { name: friend.displayName }));
            return true;
        } catch (error) {
            if (error instanceof ApiError && error.status >= 400 && error.status < 500) problem.value = describeError(error);
            else toast.error(describeError(error));
            return false;
        } finally {
            accepting.value = false;
        }
    }

    return { invitation, problem, accepting, accept };
}
