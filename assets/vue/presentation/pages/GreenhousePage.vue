<script setup lang="ts">
import { useLoad } from '../../application/useLoad.ts';
import { computed, nextTick, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import DewSources from '../components/greenhouse/DewSources.vue';
import ExpeditionPanel from '../components/greenhouse/ExpeditionPanel.vue';
import FacilityTable from '../components/greenhouse/FacilityTable.vue';
import GreenhouseResources from '../components/greenhouse/GreenhouseResources.vue';
import PlantDialog from '../components/greenhouse/PlantDialog.vue';
import PotTable from '../components/greenhouse/PotTable.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import PageSection from '../components/ui/PageSection.vue';
import { useApi } from '../../infrastructure/useApi.ts';
import { useCelebration } from '../../application/useCelebration.ts';
import { useDew } from '../composables/useDew.ts';
import { useToast } from '../../application/useToast.ts';
import type { Species } from '../../domain/herbarium/species.ts';
import type { Facility, FacilityId } from '../../domain/greenhouse/facility.ts';
import type { Pot } from '../../domain/greenhouse/pot.ts';
import type { Rarity } from '../../domain/herbarium/catalog.ts';
import type { Quadrant } from '../../domain/tasks/task.ts';
import { describeError } from '../../application/describeError.ts';

const { t } = useI18n();
const api = useApi();
const toast = useToast();
const { yieldOf } = useDew();
const { holdAchievements, releaseAchievements } = useCelebration();

interface Greenhouse {
    dew: number;
    dewGathered: number;
    yieldTenths: number;
    wateringMultiplier: number;
    pots: Pot[];
    maxPots: number;
    facilities: Facility[];
    expedition: { cost: number; trips: number; speciesLeft: number };
    plantable: { species: string; rarity: Rarity; yield: number; pot: number | null }[];
    taskDew: { quadrant: Quadrant | null; base: number; watering: number; mist: number; amount: number }[];
}

type Expedition = { species: Species; nextCost: number };

const greenhouse = ref<Greenhouse | null>(null);
useLoad('/api/greenhouse', greenhouse);

const glasshouse = computed(() => greenhouse.value?.facilities.find((facility) => facility.id === 'glasshouse')?.level ?? 1);
const subtitle = computed(() => (greenhouse.value
    ? t('greenhouse.subtitle', {
        level: glasshouse.value,
        pots: t('greenhouse.potCount', greenhouse.value.pots.length),
        yield: yieldOf(greenhouse.value.yieldTenths),
    }, greenhouse.value.yieldTenths / 10)
    : null));

const busy = ref(false);
const plantingPot = ref<number | null>(null);
const plantOpen = ref(false);
const potTable = ref<InstanceType<typeof PotTable> | null>(null);
const facilityTable = ref<InstanceType<typeof FacilityTable> | null>(null);
const found = ref<Expedition | null>(null);

async function act<T>(action: () => Promise<T>, success: ((data: T) => string) | null = null) {
    busy.value = true;
    try {
        const data = await action();
        if (success) toast.success(success(data));
        return { data };
    } catch (error) {
        toast.error(describeError(error));
        return null;
    } finally {
        busy.value = false;
    }
}

function choosePot(pot: number) {
    plantingPot.value = pot;
    plantOpen.value = true;
}

async function plant(species: string) {
    const pot = plantingPot.value;
    const planted = await act(() => api.put(`/api/greenhouse/pots/${pot}`, { species }), () => t('greenhouse.plant.done', { name: t(`species.${species}`), pot }));
    if (planted) plantOpen.value = false;
}

async function unplant(pot: number) {
    await act(() => api.del(`/api/greenhouse/pots/${pot}`), () => t('greenhouse.pots.unplanted', { pot }));
    await nextTick();
    potTable.value?.focusPot(pot);
}

function returnToPot(event: Event) {
    event.preventDefault();
    const pot = plantingPot.value;
    window.setTimeout(() => { if (pot !== null) potTable.value?.focusPot(pot); }, 0);
}

async function upgrade(id: FacilityId, level: number) {
    const upgraded = await act(() => api.post(`/api/greenhouse/facilities/${id}/upgrade`, { level }), () => t(`greenhouse.facilities.${id}.upgraded`, { level }));
    if (!upgraded) await api.refreshAll();
    await nextTick();
    facilityTable.value?.focusFacility(id);
}

async function launch() {
    holdAchievements();
    const expedition = await act(() => api.post<Expedition>('/api/greenhouse/expeditions'));
    if (expedition) found.value = expedition.data;
    else releaseAchievements();
}

onUnmounted(releaseAchievements);
</script>

<template>
    <div class="page page--wide greenhouse">
        <PageHeader :title="t('greenhouse.title')" :subtitle="subtitle" />
        <template v-if="greenhouse">
            <p class="greenhouse__hint">{{ t('greenhouse.intro') }}</p>
            <GreenhouseResources :greenhouse="greenhouse" />

            <PageSection :title="t('greenhouse.pots.title')">
                <p class="greenhouse__hint">{{ t(greenhouse.plantable.length ? 'greenhouse.pots.hint' : 'greenhouse.pots.noMoss') }}</p>
                <PotTable ref="potTable" :pots="greenhouse.pots" :max-pots="greenhouse.maxPots" :busy="busy" @plant="choosePot" @unplant="unplant" />
            </PageSection>

            <PageSection :title="t('greenhouse.facilities.title')">
                <p class="greenhouse__hint">{{ t('greenhouse.facilities.hint') }}</p>
                <FacilityTable ref="facilityTable" :facilities="greenhouse.facilities" :dew="greenhouse.dew" :busy="busy" @upgrade="upgrade" />
            </PageSection>

            <div class="greenhouse__columns">
                <PageSection :title="t('greenhouse.expedition.section')">
                    <ExpeditionPanel v-model:found="found" :expedition="greenhouse.expedition" :dew="greenhouse.dew" :busy="busy" @launch="launch" @returned="releaseAchievements" />
                </PageSection>
                <PageSection :title="t('greenhouse.sources.title')">
                    <DewSources :sources="greenhouse.taskDew" :yield-tenths="greenhouse.yieldTenths" :watering-multiplier="greenhouse.wateringMultiplier" />
                </PageSection>
            </div>

            <PlantDialog v-model:open="plantOpen" :pot="plantingPot" :plantable="greenhouse.plantable" :busy="busy" @choose="plant" @close-auto-focus="returnToPot" />
        </template>
    </div>
</template>

<style scoped>
.greenhouse__hint { max-width: 48rem; color: var(--color-muted); font-size: var(--font-size-md); }
.greenhouse__columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: var(--space-5); }

@media (max-width: 68rem) {
    .greenhouse__columns { grid-template-columns: minmax(0, 1fr); }
}
</style>
