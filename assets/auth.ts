import { createApp, type Component } from 'vue';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import LoginPage from './vue/presentation/pages/auth/LoginPage.vue';
import { i18n } from './vue/i18n/index.ts';

const PAGES: Record<string, Component> = { LoginPage };

const root = document.getElementById('auth');
const page = PAGES[root?.dataset['component'] ?? ''];
if (!root || !page) throw new Error('No page to show in #auth');
createApp(page, JSON.parse(String(root.dataset['props']))).use(i18n).mount(root);
