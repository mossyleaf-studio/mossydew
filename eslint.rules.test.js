import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { endpointWriters, staleAnswerGuard, wideComposables, wrongImports } from './eslint.config.js';

const eslint = new ESLint();

const lint = async (code, filePath) => {
    const [{ messages }] = await eslint.lintText(code, { filePath });
    const fatal = messages.find((message) => message.fatal);
    if (fatal) throw new Error(`${filePath} was not parsed: ${fatal.message}`);
    return messages;
};

const page = 'assets/vue/presentation/pages/TodayPage.vue';
const module = 'assets/vue/presentation/components/nav/sections.js';
const testFile = 'assets/vue/presentation/components/nav/sections.test.js';
const typedModule = 'assets/vue/domain/tasks/days.ts';
const typedTestFile = 'assets/vue/domain/tasks/days.test.ts';

const messagesFor = async (code, filePath, expected) => (await lint(code, filePath)).filter((message) => message.message.includes(expected));

const vue = (template) => `<template>\n    <ul>${template}</ul>\n</template>\n`;
const typed = (script) => `<script setup lang="ts">\n${script}</script>\n\n<template>\n    <p />\n</template>\n`;
const indexed = (row) => vue(`<li v-for="(item, index) in 3" :key="index">${row}</li>`);

describe('project rules', { timeout: 60000 }, () => {
    it.each([
        ['fetch', "fetch('/a');\n", 'useApi'],
        ['window.fetch', "window.fetch('/a');\n", 'useApi'],
        ['XMLHttpRequest', 'new XMLHttpRequest();\n', 'useApi'],
        ['globalThis.XMLHttpRequest', 'new globalThis.XMLHttpRequest();\n', 'useApi'],
        ['localStorage', "localStorage.getItem('a');\n", 'infrastructure/device/storage.ts'],
        ['window.localStorage', "window.localStorage.getItem('a');\n", 'infrastructure/device/storage.ts'],
        ['globalThis.sessionStorage', "globalThis.sessionStorage.getItem('a');\n", 'infrastructure/device/storage.ts'],
        ['new Date()', 'export const now = new Date();\n', 'useDates'],
        ['an awaited read', 'export async function go(api, view) { view.value = await api.get("/a"); }\n', 'api.load'],
    ])('refuses %s', async (_name, code, expected) => {
        expect(await messagesFor(code, module, expected)).toHaveLength(1);
        expect(await messagesFor(code, typedModule, expected)).toHaveLength(1);
        expect(await messagesFor(typed(code), page, expected)).toHaveLength(1);
    });

    it.each([
        [typedModule, 'export const twice = (value: number): number => value * 2;\n', 'const unused: number = 1;\n'],
        [page, typed('defineProps<{ value: number }>();\n'), typed('const unused: number = 1;\n')],
    ])('parses TypeScript in %s and refuses an unused variable', async (file, correct, unused) => {
        expect(await lint(correct, file)).toEqual([]);
        expect((await lint(unused, file)).map((message) => message.ruleId)).toEqual(['@typescript-eslint/no-unused-vars']);
    });

    it.each([
        ['a request through useApi', "export const go = (api) => api.get('/a');\n"],
        ['the storage module', 'export const go = (withStorage) => withStorage((storage) => storage.length);\n'],
        ['a dated Date and Date.now()', 'export const go = (value) => [new Date(value), Date.now()];\n'],
        ['the answer to a write', 'export async function go(api, a) { a.value = await api.post("/a"); a.value = await api.put("/a"); a.value = await api.patch("/a"); a.value = await api.del("/a"); }\n'],
    ])('accepts %s', async (_name, code) => {
        expect(await lint(code, module)).toEqual([]);
    });

    it.each(['<input>', '<div><BaseSelect /></div>', '<SwitchRoot />', '<TaskComposer />', '<SubtaskChecklist />', '<Toggle />', '<AutocompleteInput />'])('refuses an index key on a row holding %s', async (row) => {
        expect(await messagesFor(indexed(row), page, 'stable :key')).toHaveLength(1);
    });

    it.each([
        ['an index key without input', indexed('<span>a</span>')],
        ['an index key on a row holding the folder icon', indexed('<FolderInput />')],
        ['a stable key on a row with inputs', vue('<li v-for="item in 3" :key="item"><input></li>')],
    ])('accepts %s', async (_name, code) => {
        expect(await lint(code, page)).toEqual([]);
    });

    it.each([
        ['a TypeScript file', typedModule, 'export const size = (value?: string) => value!.length;\n'],
        ['the script of a component', page, typed('defineProps<{ value?: string }>();\nconst size = (value?: string) => value!.length;\nsize();\n')],
        ['a template', page, '<script setup lang="ts">\ndefineProps<{ value?: string }>();\n</script>\n\n<template>\n    <p>{{ value!.length }}</p>\n</template>\n'],
    ])('refuses a non-null assertion in %s', async (_name, file, code) => {
        expect(await messagesFor(code, file, 'check for null')).toHaveLength(1);
    });

    it('accepts a non-null assertion in a test', async () => {
        expect(await lint('export const size = (value?: string) => value!.length;\n', typedTestFile)).toEqual([]);
    });

    it('refuses v-html and accepts text', async () => {
        const rules = async (code) => (await lint(code, page)).map((message) => message.ruleId);

        expect(await rules(vue('<li v-html="\'a\'" />'))).toContain('vue/no-v-html');
        expect(await rules(vue('<li v-text="\'a\'" />'))).toEqual([]);
    });

    it.each([
        ['assets/vue/infrastructure/useApi.ts', "fetch('/a');\n", 'useApi'],
        ['assets/vue/infrastructure/device/storage.ts', "window.localStorage.getItem('a');\n", 'infrastructure/device/storage.ts'],
        ['assets/vue/application/useDates.ts', 'export const now = new Date();\n', 'useDates'],
        [testFile, "fetch('/a');\n", 'useApi'],
        [testFile, "window.localStorage.getItem('a');\n", 'infrastructure/device/storage.ts'],
        [testFile, 'export const now = new Date();\n', 'useDates'],
        [typedTestFile, "fetch('/a');\n", 'useApi'],
        [typedTestFile, "window.localStorage.getItem('a');\n", 'infrastructure/device/storage.ts'],
        [typedTestFile, 'export const now = new Date();\n', 'useDates'],
    ])('exempts %s from its rule', async (file, code, expected) => {
        expect(await messagesFor(code, file, expected)).toEqual([]);
    });

    it.each([
        ['assets/vue/infrastructure/useApi.ts', 'export const now = new Date();\n', 'useDates'],
        ['assets/vue/infrastructure/device/storage.ts', "fetch('/a');\n", 'useApi'],
        ['assets/vue/application/useDates.ts', "window.localStorage.getItem('a');\n", 'infrastructure/device/storage.ts'],
        [testFile, 'export async function go(view) { view.value = await go(); }\n', 'api.load'],
    ])('keeps %s under the other rules', async (file, code, expected) => {
        expect(await messagesFor(code, file, expected)).toHaveLength(1);
    });
});

const rulesOf = async (code, filePath, ruleId) => (await lint(code, filePath)).filter((message) => message.ruleId === ruleId);
const source = (filePath, code) => (filePath.endsWith('.vue') ? typed(code) : code);
const importsOf = (code, filePath) => rulesOf(source(filePath, code), filePath, 'no-restricted-imports');

describe('import directions', { timeout: 60000 }, () => {
    it.each([
        ['assets/vue/presentation/pages/A.vue', '../../application/useToast.ts', '../../infrastructure/useApi.ts'],
        ['assets/vue/presentation/components/ui/A.vue', '../../../domain/tasks/task.ts', '../../../infrastructure/useApi.ts'],
        ['assets/vue/application/a.ts', '../infrastructure/useApi.ts', '../presentation/icons.ts'],
        ['assets/vue/application/mysteries/a.ts', '../../i18n/index.ts', '../../presentation/icons.ts'],
        ['assets/vue/infrastructure/a.ts', '../domain/tasks/task.ts', '../i18n/index.ts'],
        ['assets/vue/infrastructure/device/a.ts', '../useSession.ts', '../../application/useSettings.ts'],
        ['assets/vue/domain/tasks/a.ts', '../focus/due.ts', '../../i18n/index.ts'],
        ['assets/vue/domain/tasks/b.ts', './task.ts', 'vue'],
        ['assets/vue/domain/tasks/a.test.ts', '../../i18n/en/tasks.json', '../../i18n/index.ts'],
        ['assets/vue/domain/tasks/b.test.ts', '../../../../../tests/Support/title-order.json', 'vue'],
        ['assets/vue/domain/tasks/c.test.ts', 'vitest', '../../infrastructure/pendingDeletes.ts'],
        ['assets/vue/i18n/a.ts', '../domain/tasks/task.ts', '../application/useSettings.ts'],
    ])('in %s accepts %s and refuses %s', async (file, accepted, refused) => {
        expect(await importsOf(`import a from '${accepted}';\na();\n`, file)).toEqual([]);
        for (const code of [`import a from '${refused}';\na();\n`, `import type { A } from '${refused}';\nexport const a: A[] = [];\n`]) {
            const [message] = await importsOf(code, file);
            expect(message?.message).toMatch(/imports? /);
        }
    });

    it.each([
        ['assets/vue/presentation/a.ts', '../infrastructure/useApi.ts'],
        ['assets/vue/application/a.ts', '../presentation/icons.ts'],
        ['assets/vue/infrastructure/a.ts', '../application/useToast.ts'],
        ['assets/vue/domain/tasks/a.ts', '../../application/useToast.ts'],
        ['assets/vue/i18n/a.ts', '../presentation/icons.ts'],
    ])('in %s refuses to re-export %s', async (file, refused) => {
        expect(await importsOf(`export { a } from '${refused}';\n`, file)).toHaveLength(1);
    });
});

const unexcepted = async (file) => {
    const [, , layer, ...below] = file.split('/');
    const sibling = ['assets/vue', layer, ...below.slice(0, -1), `unlisted${file.slice(file.indexOf('.'))}`].join('/');
    return lint(readFileSync(file, 'utf8'), sibling);
};

describe('exceptions', { timeout: 60000 }, () => {
    it.each(Object.entries(wrongImports))('%s still needs each of its wrong imports', async (file, targets) => {
        expect(existsSync(file), `${file} is gone: delete its line`).toBe(true);
        const refused = (await unexcepted(file)).filter((message) => message.ruleId === 'no-restricted-imports').map((message) => message.message);
        for (const target of targets) {
            expect(refused.filter((message) => message.includes(`${target}' import`)), `${file} no longer imports ${target}`).not.toEqual([]);
        }
        expect(await rulesOf(readFileSync(file, 'utf8'), file, 'no-restricted-imports')).toEqual([]);
    });

    it('refuses a wrong import that a listed file does not name', async () => {
        expect(await importsOf("import a from '../../infrastructure/useSession.ts';\na();\n", 'assets/vue/presentation/pages/FocusPage.vue')).toHaveLength(1);
    });

    it.each(Object.keys(wideComposables))('%s still returns more than 10 members', async (file) => {
        expect(existsSync(file), `${file} is gone: delete its line`).toBe(true);
        expect((await unexcepted(file)).filter((message) => message.message.includes('at most 10')), `${file} is no longer wide`).not.toEqual([]);
    });

    it.each(['application', 'infrastructure', 'presentation/composables'])('limits a composable of %s to 10 members', async (folder) => {
        const composable = (size) => `export function useA() {\n    return { ${Array.from({ length: size }, (_, i) => `a${i}: ${i}`).join(', ')} };\n}\n`;
        expect(await messagesFor(composable(10), `assets/vue/${folder}/useA.ts`, 'at most 10')).toEqual([]);
        expect(await messagesFor(composable(11), `assets/vue/${folder}/useA.ts`, 'at most 10')).toHaveLength(1);
    });
});

describe('awaited answers of endpoint functions', () => {
    const endpoints = [
        "export const fetchThings = (target) => api.load('/a', target);",
        "export const readThing = () => api.get('/a');",
        'export async function saveThing(name) {',
        "    return api.post('/a', { name });",
        '}',
        "export const removeThing = (id) => useApi().del(`/a/${id}`);",
        '',
    ].join('\n');

    const refusals = async (writers, call) => {
        const guarded = new ESLint({ overrideConfigFile: true, overrideConfig: [{ rules: { 'no-restricted-syntax': ['error', staleAnswerGuard(writers)] } }] });
        const [{ messages }] = await guarded.lintText(`async function go(view) { view.value = await ${call}; }\n`);
        return messages.length;
    };

    it('accepts those that write, and refuses those that read and any other function', async () => {
        const folder = mkdtempSync(join(tmpdir(), 'endpoints-'));
        writeFileSync(join(folder, 'things.ts'), endpoints);
        const writers = endpointWriters(folder);
        rmSync(folder, { recursive: true });

        expect(writers).toEqual(['saveThing', 'removeThing']);
        expect(await refusals(writers, 'saveThing("a")')).toBe(0);
        expect(await refusals(writers, 'api.post("/a")')).toBe(0);
        for (const call of ['fetchThings(view)', 'readThing()', 'other()']) expect(await refusals(writers, call)).toBe(1);
    });

    it('runs without the folder', async () => {
        const writers = endpointWriters(join(tmpdir(), 'no-such-endpoints'));

        expect(writers).toEqual([]);
        expect(await refusals(writers, 'saveThing("a")')).toBe(1);
    });
});
