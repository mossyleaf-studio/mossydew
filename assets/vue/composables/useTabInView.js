import { onBeforeUnmount, onMounted } from 'vue';

export function useTabInView() {
    let tabbed = false;

    const key = (event) => { tabbed = event.key === 'Tab'; };
    const press = () => { tabbed = false; };
    const show = ({ target }) => {
        if (tabbed && target.matches('#main *')) target.scrollIntoView({ block: 'nearest' });
        tabbed = false;
    };

    onMounted(() => {
        document.addEventListener('keydown', key, true);
        document.addEventListener('pointerdown', press, true);
        document.addEventListener('focusin', show);
    });

    onBeforeUnmount(() => {
        document.removeEventListener('keydown', key, true);
        document.removeEventListener('pointerdown', press, true);
        document.removeEventListener('focusin', show);
    });
}
