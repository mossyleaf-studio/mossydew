<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { SwitchRoot, SwitchThumb } from 'reka-ui';
import { useI18n } from 'vue-i18n';
import AdhdIntroSheet from '../components/settings/AdhdIntroSheet.vue';
import ApiTokenSettings from '../components/settings/ApiTokenSettings.vue';
import AppearanceSettings from '../components/settings/AppearanceSettings.vue';
import BaseButton from '../components/ui/BaseButton.vue';
import BaseSelect from '../components/ui/BaseSelect.vue';
import FormField from '../components/ui/FormField.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import PageSection from '../components/ui/PageSection.vue';
import { adhdMode, chooseAdhdMode } from '../../application/useAdhdMode.ts';
import { useApi } from '../../infrastructure/useApi.ts';
import { dropZones } from '../../application/useDropZones.ts';
import { useInstall } from '../../application/useInstall.ts';
import { chooseMysteries, mysteriesEnabled } from '../../application/useMysteries.ts';
import { useSession } from '../../infrastructure/useSession.ts';
import { saveSettings } from '../../application/useSettings.ts';
import { useSound } from '../../application/useSound.ts';
import { savedTimezone } from '../../application/useTimezone.ts';
import { useToast } from '../../application/useToast.ts';
import { LANGUAGES, currentLanguage } from '../../i18n/locale.ts';
import { forgetAccount } from '../../infrastructure/device/accountStorage.ts';
import { withStorage } from '../../infrastructure/device/storage.ts';
import { describeError } from '../../application/describeError.ts';

const { t } = useI18n();
const api = useApi();
const toast = useToast();
const session = useSession();
const { enabled: sound, drip } = useSound();
const { state: installState, install } = useInstall();
const backupInput = ref<HTMLInputElement | null>(null);

interface Backup {
    task?: unknown;
    project?: unknown;
    boards?: unknown;
}
const importing = ref(false);
const IMPORT_LIMIT_MIB = 16;

async function importBackup(event: Event) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    importing.value = true;
    try {
        const parsed: (Backup & { data?: Backup | null }) | null = JSON.parse(await file.text());
        if (parsed === null) {
            toast.error(t('settings.import.notJson'));
            return;
        }
        const { task, project, boards } = parsed.data ?? parsed;
        const backup = { task, project, boards };
        if (new Blob([JSON.stringify(backup)]).size > IMPORT_LIMIT_MIB * 1024 * 1024) {
            toast.error(t('settings.import.tooLarge', { limit: IMPORT_LIMIT_MIB }));
            return;
        }
        const report = await api.post<{ imported: number; skipped: number; projects: number }>('/api/imports/super-productivity', backup);
        toast.success(t('settings.import.done', { ...report }));
    } catch (error) {
        toast.error(error instanceof SyntaxError ? t('settings.import.notJson') : describeError(error));
    } finally {
        importing.value = false;
    }
}

const timezones = computed(() => [...new Set([...Intl.supportedValuesOf('timeZone'), 'UTC', savedTimezone.value])].filter((zone): zone is string => Boolean(zone))
    .sort()
    .map((zone) => ({ value: zone, label: zone.replaceAll('_', ' ') })));
const language = ref(currentLanguage());
const languages = computed(() => LANGUAGES.map((known) => ({ value: known.value, label: known.label })));

async function saveTimezone(value: unknown) {
    if (typeof value !== 'string') return;
    try {
        await saveSettings({ timezone: value });
        toast.success(t('settings.timezoneSaved'));
    } catch (error) {
        toast.error(describeError(error));
    }
}

async function saveLanguage(value: unknown) {
    if (value !== 'en' && value !== 'fr') return;
    try {
        await saveSettings({ language: value });
        window.location.reload();
    } catch (error) {
        toast.error(describeError(error));
    }
}

function toggleSound(value: boolean) {
    sound.value = value;
    if (value) drip();
}

const toggleMysteries = (value: boolean) => toast.attempt(() => chooseMysteries(value));

const adhdIntro = ref(false);
const adhdIntroFrom = ref('settings-adhd');

function showAdhdIntro(from: string) {
    adhdIntroFrom.value = from;
    adhdIntro.value = true;
}

async function switchAdhdMode(enabled: boolean) {
    await chooseAdhdMode(enabled);
    if (enabled && adhdMode.value) showAdhdIntro('settings-adhd');
}

function returnFromAdhdIntro(event: Event) {
    event.preventDefault();
    document.getElementById(adhdIntroFrom.value)?.focus();
}

function signOut() {
    withStorage(forgetAccount);
}
</script>

<template>
    <div class="page">
        <PageHeader :title="t('settings.title')" :subtitle="session?.email ?? null" />
        <PageSection :title="t('settings.preferences')">
            <div class="settings">
                <FormField :label="t('settings.timezone')" :hint="t('settings.timezoneHint')" as="div">
                    <BaseSelect :model-value="savedTimezone ?? ''" :options="timezones" @update:model-value="saveTimezone" />
                </FormField>
                <FormField :label="t('settings.language')" as="div">
                    <BaseSelect :model-value="language" :options="languages" @update:model-value="saveLanguage" />
                </FormField>
                <label class="settings__switch">
                    <SwitchRoot :model-value="sound" class="switch" @update:model-value="toggleSound"><SwitchThumb class="switch__thumb" /></SwitchRoot>
                    <span>{{ t('settings.sound') }}</span>
                </label>
                <div class="settings__switch settings__switch--hinted">
                    <SwitchRoot id="settings-drop-zones" v-model="dropZones" class="switch" aria-describedby="settings-drop-zones-hint"><SwitchThumb class="switch__thumb" /></SwitchRoot>
                    <span class="settings__switch-text">
                        <label for="settings-drop-zones" class="settings__switch-label">{{ t('settings.dropZones') }}</label>
                        <span id="settings-drop-zones-hint" class="settings__hint">{{ t('settings.dropZonesHint') }}</span>
                    </span>
                </div>
                <div class="settings__switch settings__switch--hinted">
                    <SwitchRoot id="settings-mysteries" :model-value="mysteriesEnabled" class="switch" aria-describedby="settings-mysteries-hint" @update:model-value="toggleMysteries"><SwitchThumb class="switch__thumb" /></SwitchRoot>
                    <span class="settings__switch-text">
                        <label for="settings-mysteries" class="settings__switch-label">{{ t('settings.mysteries') }}</label>
                        <span id="settings-mysteries-hint" class="settings__hint">{{ t('settings.mysteriesHint') }}</span>
                    </span>
                </div>
                <div class="settings__switch settings__switch--hinted">
                    <SwitchRoot id="settings-adhd" :model-value="adhdMode" class="switch switch--roomy" aria-describedby="settings-adhd-hint" @update:model-value="switchAdhdMode"><SwitchThumb class="switch__thumb" /></SwitchRoot>
                    <span class="settings__switch-text">
                        <label for="settings-adhd" class="settings__switch-label">{{ t('settings.adhdMode') }}</label>
                        <span id="settings-adhd-hint" class="settings__hint">{{ t('settings.adhdModeHint') }}</span>
                        <BaseButton v-if="adhdMode" id="settings-adhd-intro" variant="ghost" class="settings__adhd-intro" @click="showAdhdIntro('settings-adhd-intro')">{{ t('settings.adhdIntro.open') }}</BaseButton>
                    </span>
                </div>
            </div>
        </PageSection>
        <PageSection :title="t('settings.appearance.title')">
            <p class="settings__intro">{{ t('settings.appearance.intro') }}</p>
            <AppearanceSettings />
        </PageSection>
        <PageSection :title="t('settings.import.title')">
            <p class="settings__intro">{{ t('settings.import.intro') }}</p>
            <div>
                <input ref="backupInput" type="file" accept="application/json,.json" hidden @change="importBackup">
                <BaseButton variant="secondary" :loading="importing" @click="backupInput?.click()">{{ t(importing ? 'settings.import.running' : 'settings.import.choose') }}</BaseButton>
            </div>
        </PageSection>
        <PageSection :title="t('settings.api.title')">
            <ApiTokenSettings />
        </PageSection>
        <PageSection :title="t('settings.app.title')">
            <p class="settings__intro">{{ t(`settings.app.${installState}`) }}</p>
            <div v-if="installState === 'prompt'"><BaseButton @click="install">{{ t('settings.app.install') }}</BaseButton></div>
        </PageSection>
        <PageSection :title="t('settings.account')">
            <div class="settings__account">
                <BaseButton v-if="session?.accountsUrl" :href="session.accountsUrl" variant="secondary">{{ t('settings.manageAccount') }}</BaseButton>
                <form method="post" action="/logout" @submit="signOut">
                    <input type="hidden" name="_csrf_token" :value="session?.logoutToken">
                    <BaseButton type="submit" variant="secondary">{{ t('settings.logout') }}</BaseButton>
                </form>
            </div>
        </PageSection>
        <div class="settings__links">
            <RouterLink to="/credits" class="settings__link">{{ t('settings.credits') }}</RouterLink>
            <RouterLink to="/settings/changelog" class="settings__link">{{ t('settings.changelog') }}</RouterLink>
        </div>
        <AdhdIntroSheet v-model:open="adhdIntro" @close-auto-focus="returnFromAdhdIntro" />
    </div>
</template>

<style scoped>
.settings { display: flex; flex-direction: column; gap: var(--space-4); max-width: 28rem; }
.settings__switch { display: flex; align-items: center; gap: var(--space-3); cursor: pointer; }
.settings__switch--hinted { align-items: flex-start; cursor: default; }
.settings__switch-text { display: flex; flex-direction: column; gap: var(--space-1); }
.settings__switch-label { cursor: pointer; }
.settings__hint { color: var(--color-subtle); font-size: var(--font-size-sm); }
.settings__adhd-intro.button { align-self: flex-start; min-height: 2.75rem; padding-inline: 0; }
.switch { position: relative; flex-shrink: 0; width: 2.5rem; height: 1.5rem; padding: 0; border: none; border-radius: var(--radius-pill); background: var(--color-border-strong); cursor: pointer; transition: background var(--transition); }
.switch[data-state="checked"] { background: var(--color-accent); }
.switch--roomy::before { content: ''; position: absolute; inset: -0.625rem -0.125rem; }
.switch__thumb { display: block; width: 1.125rem; height: 1.125rem; border-radius: 50%; background: var(--color-surface); box-shadow: var(--shadow); transform: translateX(0.1875rem); transition: transform var(--transition); }
.switch__thumb[data-state="checked"] { transform: translateX(1.1875rem); }
.settings__intro { max-width: 36rem; color: var(--color-muted); font-size: var(--font-size-md); }
.settings__account { display: flex; flex-wrap: wrap; gap: var(--space-3); }
.settings__links { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-5); }
.settings__link { color: var(--color-muted); font-size: var(--font-size-sm); }
</style>
