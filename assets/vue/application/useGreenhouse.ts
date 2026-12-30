import { onScopeDispose, ref } from 'vue';
import { useApi } from '../infrastructure/useApi.ts';
import { launchExpedition, loadGreenhouse, plantPot, unplantPot, upgradeFacility } from '../infrastructure/api/gamification.ts';
import { describeError } from './describeError.ts';
import { useCelebration } from './useCelebration.ts';
import { useLoad } from './useLoad.ts';
import { useToast } from './useToast.ts';
import { t } from '../i18n/index.ts';
import type { FacilityId } from '../domain/greenhouse/facility.ts';
import type { Expedition, Greenhouse } from '../domain/greenhouse/greenhouse.ts';

export function useGreenhouse() {
    const toast = useToast();
    const { holdAchievements, releaseAchievements } = useCelebration();
    const greenhouse = ref<Greenhouse | null>(null);
    useLoad(loadGreenhouse, greenhouse);
    const busy = ref(false);
    const found = ref<Expedition | null>(null);
    onScopeDispose(releaseAchievements);

    async function act<T>(action: () => Promise<T>, done: (data: T) => void) {
        busy.value = true;
        try {
            done(await action());
            return true;
        } catch (error) {
            toast.error(describeError(error));
            return false;
        } finally {
            busy.value = false;
        }
    }

    const plant = (pot: number, species: string) => act(() => plantPot(pot, species), () => toast.success(t('greenhouse.plant.done', { name: t(`species.${species}`), pot })));

    const unplant = (pot: number) => act(() => unplantPot(pot), () => toast.success(t('greenhouse.pots.unplanted', { pot })));

    async function upgrade(id: FacilityId, level: number) {
        const upgraded = await act(() => upgradeFacility(id, level), () => toast.success(t(`greenhouse.facilities.${id}.upgraded`, { level })));
        if (!upgraded) await useApi().refreshAll();
    }

    async function launch() {
        holdAchievements();
        const launched = await act(launchExpedition, (expedition) => { found.value = expedition; });
        if (!launched) releaseAchievements();
    }

    return { greenhouse, busy, found, plant, unplant, upgrade, launch, releaseAchievements };
}
