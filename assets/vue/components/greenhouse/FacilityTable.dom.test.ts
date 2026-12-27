import { expect, it, vi } from 'vitest';
import FacilityTable from './FacilityTable.vue';
import { button, find, mount, until } from '../ui/mountComponent.js';

const barrel = { id: 'rain_barrel', level: 3, maxLevel: 4, effect: 5, nextEffect: 6, cost: 1800 };

it('keeps the confirmed level when the facility reaches its last one meanwhile', async () => {
    const onUpgrade = vi.fn();
    const state = await mount(FacilityTable, { facilities: [barrel], dew: 5000, onUpgrade });

    button('Upgrade the Rain barrel to level 4')!.click();
    await until(() => expect(find('[role="alertdialog"]')).not.toBeNull());
    Object.assign(state, { facilities: [{ ...barrel, level: 4, effect: 6, nextEffect: null, cost: null }] });
    await until(() => expect(button('Upgrade for 1,800 dew')).not.toBeNull());
    button('Upgrade for 1,800 dew')!.click();

    expect(onUpgrade).toHaveBeenCalledWith('rain_barrel', 4);
    await until(() => expect(document.activeElement!.classList).toContain('facilities__name'));
});
