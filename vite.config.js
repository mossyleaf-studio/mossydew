import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import symfonyPlugin from 'vite-plugin-symfony';

const assetsDir = process.env.ASSETS_DIR ?? 'build';
const devPort = Number(process.env.VITE_DEV_PORT ?? 5174);

export default defineConfig({
    plugins: [vue(), symfonyPlugin()],
    base: `/${assetsDir}/`,
    server: {
        host: '0.0.0.0',
        port: 5174,
        strictPort: true,
        origin: `http://localhost:${devPort}`,
        cors: true,
    },
    build: {
        outDir: `public/${assetsDir}`,
        emptyOutDir: true,
        rollupOptions: {
            input: {
                app: './assets/app.js',
                auth: './assets/auth.js',
            },
        },
    },
    test: {
        setupFiles: ['vitest.setup.js'],
        projects: [
            { extends: true, test: { name: 'node', environment: 'node', include: ['assets/**/*.test.{js,ts}', 'eslint.rules.test.js'], exclude: ['assets/**/*.dom.test.{js,ts}'] } },
            { extends: true, test: { name: 'dom', environment: 'happy-dom', include: ['assets/**/*.dom.test.{js,ts}'] } },
        ],
    },
});
