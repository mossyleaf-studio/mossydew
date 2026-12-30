<script setup lang="ts">
import { RouterLink, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import BaseButton from '../components/ui/BaseButton.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import { useFriendInvite } from '../../application/useFriendInvite.ts';

const props = defineProps<{ token: string }>();

const { t } = useI18n();
const router = useRouter();
const { invitation, problem, accepting, accept } = useFriendInvite(props.token);

async function join() {
    if (await accept()) router.push('/friends');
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
            <div><BaseButton :loading="accepting" @click="join">{{ t('friends.join.accept') }}</BaseButton></div>
        </template>
    </div>
</template>

<style scoped>
.join__text { max-width: 36rem; font-size: var(--font-size-md); }
</style>
