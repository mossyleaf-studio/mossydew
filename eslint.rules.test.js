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
const module = 'assets/vue/tasks/days.js';
const testFile = 'assets/vue/tasks/days.test.js';

const messagesFor = async (code, filePath, expected) => (await lint(code, filePath)).filter((message) => message.message.includes(expected));

const vue = (template) => `<template>\n    <ul>${template}</ul>\n</template>\n`;
const indexed = (row) => vue(`<li v-for="(item, index) in 3" :key="index">${row}</li>`);

describe('project rules', { timeout: 60000 }, () => {
    it.each([
        ['fetch', "fetch('/a');\n", 'useApi'],
        ['window.fetch', "window.fetch('/a');\n", 'useApi'],
        ['XMLHttpRequest', 'new XMLHttpRequest();\n', 'useApi'],
        ['globalThis.XMLHttpRequest', 'new globalThis.XMLHttpRequest();\n', 'useApi'],
        ['localStorage', "localStorage.getItem('a');\n", 'device/storage.js'],
        ['window.localStorage', "window.localStorage.getItem('a');\n", 'device/storage.js'],
        ['globalThis.sessionStorage', "globalThis.sessionStorage.getItem('a');\n", 'device/storage.js'],
        ['new Date()', 'export const now = new Date();\n', 'useDates'],
        ['an awaited read', 'export async function go(api, view) { view.value = await api.get("/a"); }\n', 'api.load'],
    ])('refuses %s', async (_name, code, expected) => {
        expect(await messagesFor(code, module, expected)).toHaveLength(1);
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

    it('refuses v-html and accepts text', async () => {
        const rules = async (code) => (await lint(code, page)).map((message) => message.ruleId);

        expect(await rules(vue('<li v-html="\'a\'" />'))).toContain('vue/no-v-html');
        expect(await rules(vue('<li v-text="\'a\'" />'))).toEqual([]);
    });

    it.each([
        ['assets/vue/composables/useApi.js', "fetch('/a');\n", 'useApi'],
        ['assets/vue/device/storage.js', "window.localStorage.getItem('a');\n", 'device/storage.js'],
        ['assets/vue/composables/useDates.js', 'export const now = new Date();\n', 'useDates'],
        [testFile, "fetch('/a');\n", 'useApi'],
        [testFile, "window.localStorage.getItem('a');\n", 'device/storage.js'],
        [testFile, 'export const now = new Date();\n', 'useDates'],
    ])('exempts %s from its rule', async (file, code, expected) => {
        expect(await messagesFor(code, file, expected)).toEqual([]);
    });

    it.each([
        ['assets/vue/composables/useApi.js', 'export const now = new Date();\n', 'useDates'],
        ['assets/vue/device/storage.js', "fetch('/a');\n", 'useApi'],
        ['assets/vue/composables/useDates.js', "window.localStorage.getItem('a');\n", 'device/storage.js'],
        [testFile, 'export async function go(view) { view.value = await go(); }\n', 'api.load'],
    ])('keeps %s under the other rules', async (file, code, expected) => {
        expect(await messagesFor(code, file, expected)).toHaveLength(1);
    });
});
