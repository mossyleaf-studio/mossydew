import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();

const lint = async (code, filePath) => {
    const [{ messages }] = await eslint.lintText(code, { filePath });
    const fatal = messages.find((message) => message.fatal);
    if (fatal) throw new Error(`${filePath} was not parsed: ${fatal.message}`);
    return messages;
};

const page = 'assets/vue/pages/TodayPage.vue';
const module = 'assets/vue/components/nav/sections.js';
const testFile = 'assets/vue/components/nav/sections.test.js';
const typedModule = 'assets/vue/tasks/days.ts';
const typedTestFile = 'assets/vue/tasks/days.test.ts';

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
        ['localStorage', "localStorage.getItem('a');\n", 'device/storage.ts'],
        ['window.localStorage', "window.localStorage.getItem('a');\n", 'device/storage.ts'],
        ['globalThis.sessionStorage', "globalThis.sessionStorage.getItem('a');\n", 'device/storage.ts'],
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
        ['assets/vue/composables/useApi.ts', "fetch('/a');\n", 'useApi'],
        ['assets/vue/device/storage.ts', "window.localStorage.getItem('a');\n", 'device/storage.ts'],
        ['assets/vue/composables/useDates.ts', 'export const now = new Date();\n', 'useDates'],
        [testFile, "fetch('/a');\n", 'useApi'],
        [testFile, "window.localStorage.getItem('a');\n", 'device/storage.ts'],
        [testFile, 'export const now = new Date();\n', 'useDates'],
        [typedTestFile, "fetch('/a');\n", 'useApi'],
        [typedTestFile, "window.localStorage.getItem('a');\n", 'device/storage.ts'],
        [typedTestFile, 'export const now = new Date();\n', 'useDates'],
    ])('exempts %s from its rule', async (file, code, expected) => {
        expect(await messagesFor(code, file, expected)).toEqual([]);
    });

    it.each([
        ['assets/vue/composables/useApi.ts', 'export const now = new Date();\n', 'useDates'],
        ['assets/vue/device/storage.ts', "fetch('/a');\n", 'useApi'],
        ['assets/vue/composables/useDates.ts', "window.localStorage.getItem('a');\n", 'device/storage.ts'],
        [testFile, 'export async function go(view) { view.value = await go(); }\n', 'api.load'],
    ])('keeps %s under the other rules', async (file, code, expected) => {
        expect(await messagesFor(code, file, expected)).toHaveLength(1);
    });
});
