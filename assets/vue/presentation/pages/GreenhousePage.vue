<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import DewSources from '../components/greenhouse/DewSources.vue';
import ExpeditionPanel from '../components/greenhouse/ExpeditionPanel.vue';
import FacilityTable from '../components/greenhouse/FacilityTable.vue';
import GreenhouseResources from '../components/greenhouse/GreenhouseResources.vue';
import PlantDialog from '../components/greenhouse/PlantDialog.vue';
import PotTable from '../components/greenhouse/PotTable.vue';
import PageHeader from '../components/ui/PageHeader.vue';
import PageSection from '../components/ui/PageSection.vue';
import { useDew } from '../composables/useDew.ts';
import { useGreenhouse } from '../../application/useGreenhouse.ts';
import type { FacilityId } from '../../domain/greenhouse/facility.ts';

const { t } = useI18n();
const { yieldOf } = useDew();
const { greenhouse, busy, found, plant, unplant, upgrade, launch, releaseAchievements } = useGreenhouse();

const glasshouse = computed(() => greenhouse.value?.facilities.find((facility) => facility.id === 'glasshouse')?.level ?? 1);
const subtitle = computed(() => (greenhouse.value
    ? t('greenhouse.subtitle', {
        level: glasshouse.value,
        pots: t('greenhouse.potCount', greenhouse.value.pots.length),
        yield: yieldOf(greenhouse.value.yieldTenths),
    }, greenhouse.value.yieldTenths / 10)
    : null));

const plantingPot = ref<number | null>(null);
const plantOpen = ref(false);
const potTable = ref<InstanceType<typeof PotTable> | null>(null);
const facilityTable = ref<InstanceType<typeof FacilityTable> | null>(null);

function choosePot(pot: number) {
    plantingPot.value = pot;
    plantOpen.value = true;
}

async function choosePlant(species: string) {
    if (plantingPot.value !== null && await plant(plantingPot.value, species)) plantOpen.value = false;
}

async function unplantPot(pot: number) {
    await unplant(pot);
    await nextTick();
    potTable.value?.focusPot(pot);
}

function returnToPot(event: Event) {
    event.preventDefault();
    const pot = plantingPot.value;
    window.setTimeout(() => { if (pot !== null) potTable.value?.focusPot(pot); }, 0);
}

async function upgradeFacility(id: FacilityId, level: number) {
    await upgrade(id, level);
    await nextTick();
    facilityTable.value?.focusFacility(id);
}
</script>

<template>
    <div class="page page--wide greenhouse">
        <PageHeader :title="t('greenhouse.title')" :subtitle="subtitle" />
        <template v-if="greenhouse">
            <p class="greenhouse__hint">{{ t('greenhouse.intro') }}</p>
            <GreenhouseResources :greenhouse="greenhouse" />

            <PageSection :title="t('greenhouse.pots.title')">
                <p class="greenhouse__hint">{{ t(greenhouse.plantable.length ? 'greenhouse.pots.hint' : 'greenhouse.pots.noMoss') }}</p>
                <PotTable ref="potTable" :pots="greenhouse.pots" :max-pots="greenhouse.maxPots" :busy="busy" @plant="choosePot" @unplant="unplantPot" />
            </PageSection>

            <PageSection :title="t('greenhouse.facilities.title')">
                <p class="greenhouse__hint">{{ t('greenhouse.facilities.hint') }}</p>
                <FacilityTable ref="facilityTable" :facilities="greenhouse.facilities" :dew="greenhouse.dew" :busy="busy" @upgrade="upgradeFacility" />
            </PageSection>

            <div class="greenhouse__columns">
                <PageSection :title="t('greenhouse.expedition.section')">
                    <ExpeditionPanel v-model:found="found" :expedition="greenhouse.expedition" :dew="greenhouse.dew" :busy="busy" @launch="launch" @returned="releaseAchievements" />
                </PageSection>
                <PageSection :title="t('greenhouse.sources.title')">
                    <DewSources :sources="greenhouse.taskDew" :yield-tenths="greenhouse.yieldTenths" :watering-multiplier="greenhouse.wateringMultiplier" />
                </PageSection>
            </div>

            <PlantDialog v-model:open="plantOpen" :pot="plantingPot" :plantable="greenhouse.plantable" :busy="busy" @choose="choosePlant" @close-auto-focus="returnToPot" />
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
