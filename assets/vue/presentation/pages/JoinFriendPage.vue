<script setup lang="ts">
import { useRequest } from '../../application/useLoad.ts';
import { ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import BaseButton from '../components/ui/BaseButton.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import { ApiError, useApi } from '../../infrastructure/useApi.ts';
import { useToast } from '../../application/useToast.ts';
import { describeError } from '../../application/describeError.ts';

const props = defineProps<{ token: string }>();

const { t } = useI18n();
const api = useApi();
const toast = useToast();
const router = useRouter();
type Invitation = { inviter: string; expiresAt: string };

const invitation = ref<Invitation | null>(null);
const problem = ref<string | null>(null);
const accepting = ref(false);

const load = useRequest(async () => {
    try {
        await api.get<Invitation>(`/api/friends/invites/${props.token}`).then((found) => { invitation.value = found; });
    } catch (error) {
        if (!(error instanceof ApiError) || error.status === 0 || error.status >= 500) throw error;
        problem.value = describeError(error);
    }
}, () => invitation.value !== null || problem.value !== null);

if (/^[0-9a-f]{48}$/.test(props.token)) void load.retry();
else problem.value = t('friends.join.broken');

async function accept() {
    accepting.value = true;
    try {
        const friend = await api.post<{ displayName: string }>(`/api/friends/invites/${props.token}/accept`);
        toast.success(t('friends.join.accepted', { name: friend.displayName }));
        router.push('/friends');
    } catch (error) {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) problem.value = describeError(error);
        else toast.error(describeError(error));
    } finally {
        accepting.value = false;
    }
}
</script>

<template>
    <div class="page">
        <PageHeader :title="t('friends.join.title')" />
        <template v-if="problem">
            <p class="join__text">{{ problem }}</p>
            <p><RouterLink to="/friends">{{ t('friends.join.back') }}</RouterLink></p>
        </template>
        <template v-else-if="invitation">
            <p class="join__text">{{ t('friends.join.intro', { name: invitation.inviter }) }}</p>
            <div><BaseButton :loading="accepting" @click="accept">{{ t('friends.join.accept') }}</BaseButton></div>
        </template>
    </div>
</template>

<style scoped>
.join__text { max-width: 36rem; font-size: var(--font-size-md); }
</style>
