import { onBeforeUnmount, onMounted } from 'vue';

export function useTabInView() {
    const root = document.documentElement;

    const key = (event: KeyboardEvent) => { root.toggleAttribute('data-tabbing', event.key === 'Tab'); };
    const press = () => { root.removeAttribute('data-tabbing'); };
    const show = ({ target }: FocusEvent) => {
        if (root.hasAttribute('data-tabbing') && (target as Element).matches('#main *')) (target as Element).scrollIntoView({ block: 'nearest' });
        press();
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
