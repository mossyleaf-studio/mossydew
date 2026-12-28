<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import BaseButton from '../components/ui/BaseButton.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import { ApiError, useApi } from '../composables/useApi.ts';
import { useToast } from '../composables/useToast.ts';

const props = defineProps<{ token: string }>();

const { t } = useI18n();
const api = useApi();
const toast = useToast();
const router = useRouter();
type Invitation = { inviter: string; expiresAt: string };

const invitation = ref<Invitation | null>(null);
const problem = ref<string | null>(null);
const accepting = ref(false);

api.get<Invitation>(`/api/friends/invites/${props.token}`).then((found) => { invitation.value = found; }).catch((error) => { problem.value = (error as Error).message; });

async function accept() {
    accepting.value = true;
    try {
        const friend = await api.post<{ displayName: string }>(`/api/friends/invites/${props.token}/accept`);
        toast.success(t('friends.join.accepted', { name: friend.displayName }));
        router.push('/friends');
    } catch (error) {
        if (error instanceof ApiError && error.status === 0) toast.error(error.message);
        else problem.value = (error as Error).message;
    } finally {
        accepting.value = false;
    }
}
</script>

<template>
    <div class="page">
        <PageHeader :title="t('friends.join.title')" />
        <p v-if="problem" class="join__text">{{ problem }}</p>
        <template v-else-if="invitation">
            <p class="join__text">{{ t('friends.join.intro', { name: invitation.inviter }) }}</p>
            <div><BaseButton :loading="accepting" @click="accept">{{ t('friends.join.accept') }}</BaseButton></div>
        </template>
    </div>
</template>

<style scoped>
.join__text { max-width: 36rem; font-size: var(--font-size-md); }
</style>
