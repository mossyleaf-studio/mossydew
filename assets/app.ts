import './vue/device/claimDevice.ts';
import { createApp } from 'vue';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/calendar.css';
import AppShell from './vue/layouts/AppShell.vue';
import { i18n } from './vue/i18n/index.ts';
import { fetchPagesInAdvance, router } from './router.ts';
import { iconSet, loadPhosphor } from './vue/icons.ts';
import './vue/composables/useInstall.ts';
import './vue/composables/useAdhdMode.ts';

const app = createApp(AppShell).use(i18n).use(router);

Promise.allSettled([router.isReady(), iconSet.value === 'phosphor' ? loadPhosphor() : null]).then(() => {
    app.mount('#app');
    fetchPagesInAdvance();
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}));
}
