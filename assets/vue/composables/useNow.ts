import { onScopeDispose, ref } from 'vue';

export function useNow() {
    const now = ref(Date.now());
    const tick = () => { now.value = Date.now(); };
    const ticker = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    onScopeDispose(() => {
        window.clearInterval(ticker);
        document.removeEventListener('visibilitychange', tick);
    });
    return now;
}
