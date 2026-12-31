import { ref, type Ref } from 'vue';
import { saveLowEnergy } from '../infrastructure/api/lowEnergy.ts';
import { describeError } from './describeError.ts';
import { useToast } from './useToast.ts';

export function useLowEnergyChoice(model: Ref<boolean>) {
    const busy = ref(false);

    return {
        busy,
        async choose(on: boolean) {
            if (busy.value) return;
            const previous = model.value;
            model.value = on;
            busy.value = true;
            try {
                await saveLowEnergy(on);
            } catch (error) {
                model.value = previous;
                useToast().error(describeError(error));
            } finally {
                busy.value = false;
            }
        },
    };
}
