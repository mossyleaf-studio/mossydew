<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import ChangelogFold from '../components/changelog/ChangelogFold.vue';
import EmptyState from '../components/ui/EmptyState.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import { useChangelog } from '../../application/useChangelog.ts';
import { useDates } from '../../application/useDates.ts';
import { isUserSection, pullRequestUrl } from '../../domain/changelog/changelog.ts';

const { t } = useI18n();
const { date } = useDates();
const { changelog } = useChangelog();
</script>

<template>
    <div class="page">
        <PageHeader :title="t('changelog.title')" :subtitle="t('changelog.intro')" />
        <template v-if="changelog">
            <EmptyState v-if="!changelog.available" :title="t('changelog.unavailable')" />
            <EmptyState v-else-if="!changelog.releases.length" :title="t('changelog.empty')" />
            <ChangelogFold v-for="(release, index) in changelog.releases" :key="release.tag" :level="2" :title="release.tag" :meta="date(release.publishedAt)" :default-open="index === 0">
                <template v-for="(section, position) in release.sections" :key="`${position}-${section.title}`">
                    <component :is="section.title ? ChangelogFold : 'div'" v-bind="section.title ? { level: 3, title: section.title, defaultOpen: isUserSection(section) } : {}">
                        <ul class="changelog__items">
                            <li v-for="(item, line) in section.items" :key="line">
                                <strong v-if="item.scope">{{ item.scope }}: </strong>{{ item.subject }}
                                <a v-if="item.pullRequest !== null" :href="pullRequestUrl(item.pullRequest)" :aria-label="t('changelog.pullRequest', { number: item.pullRequest })" target="_blank" rel="noopener">#{{ item.pullRequest }}</a>
                            </li>
                        </ul>
                    </component>
                </template>
            </ChangelogFold>
        </template>
    </div>
</template>

<style scoped>
.changelog__items { display: flex; flex-direction: column; gap: var(--space-2); margin: 0; padding-left: var(--space-5); font-size: var(--font-size-md); overflow-wrap: anywhere; }
</style>
