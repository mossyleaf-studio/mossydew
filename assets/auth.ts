import { createApp, type Component } from 'vue';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import LoginPage from './vue/pages/auth/LoginPage.vue';
import { i18n } from './vue/i18n/index.ts';

const PAGES: Record<string, Component> = { LoginPage };

const root = document.getElementById('auth')!;
createApp(PAGES[root.dataset['component']!]!, JSON.parse(root.dataset['props']!)).use(i18n).mount(root);
