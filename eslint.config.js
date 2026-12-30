import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import tseslint from 'typescript-eslint';
import base from './eslint.base.js';

const inputLike = '^(input|select|textarea|Base(Select|DatePicker)|(Autocomplete|ColorField|Combobox|Editable|TagsInput|PinInput)(Root|Input)|(Checkbox|Switch|RadioGroup|ToggleGroup|Select|Slider|NumberField|DatePicker|DateRangePicker|DateField|DateRangeField|TimeField|TimeRangeField|ColorSlider|ColorArea|MonthPicker|MonthRangePicker|YearPicker|YearRangePicker|Rating|CheckboxGroup|Listbox)Root|NumberFieldInput|Toggle|SubtaskChecklist|QuadrantPicker|DurationChips|TaskComposer|SubtaskComposer)$';
const indexKeyedRow = "VElement:has(> VStartTag:has(VAttribute[key.name.name='for']):has(VAttribute[key.argument.name='key'][value.expression.name=/^(i|idx|index|.*Index)$/]))";
const indexKeyedRowGuard = {
    selector: `${indexKeyedRow}:matches([rawName=/${inputLike}/], :has(VElement[rawName=/${inputLike}/]))`,
    message: 'A row that holds inputs needs a stable :key (an id or a key made when the row is added), never its v-for index: removing a row would leave what was typed on the wrong one.',
};

const apiCall = (methods) => new RegExp(`(?:\\bapi|\\buseApi\\(\\))\\s*\\.\\s*(?:${methods})\\b`);

export const endpointWriters = (folder) => (existsSync(folder) ? readdirSync(folder) : [])
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
    .flatMap((name) => readFileSync(join(folder, name), 'utf8').split(/^(?=[a-z])/m))
    .filter((statement) => apiCall('post|put|patch|del').test(statement) && !apiCall('load|reload|get').test(statement))
    .flatMap((statement) => /^export (?:async )?(?:const|function) (\w+)/.exec(statement)?.[1] ?? []);

export const staleAnswerGuard = (writers) => ({
    selector: `AssignmentExpression[left.property.name='value'][right.type='AwaitExpression']:not([right.argument.callee.object.name='api'][right.argument.callee.property.name=/^(post|put|patch|del)$/])${writers.length ? `:not([right.argument.callee.name=/^(${writers.join('|')})$/])` : ''}`,
    message: 'Load through useApi().load, which drops stale answers (api.load); never assign an awaited result to .value.',
});

const writers = endpointWriters(join(dirname(fileURLToPath(import.meta.url)), 'assets/vue/infrastructure/api'));

const currentTimeGuard = {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message: 'Take the current day or time from useDates() (application/useDates.ts), never new Date().',
};

const nonNullGuard = {
    selector: 'TSNonNullExpression',
    message: 'No value! outside tests: check for null, keep the value in a variable, or give it a better type.',
};

const banned = (names, message) => ({
    globals: names.map((name) => ({ name, message })),
    properties: names.flatMap((property) => ['window', 'globalThis'].map((object) => ({ object, property, message }))),
});

const network = banned(['fetch', 'XMLHttpRequest'], 'Call the server through useApi (infrastructure/useApi.ts).');
const storage = banned(['localStorage', 'sessionStorage'], 'Go through withStorage (infrastructure/device/storage.ts), which survives a browser that refuses storage.');

const rawNetwork = {
    'assets/vue/infrastructure/useApi.ts': 'the one place that sends requests',
};

const rawStorage = {
    'assets/vue/infrastructure/device/storage.ts': 'the storage module itself',
};

const currentTime = {
    'assets/vue/application/useDates.ts': 'the clock every other file reads',
};

const testFiles = {
    'assets/**/*.test.{js,ts}': 'tests stub the network, the storage and the clock, and fail on a null',
};

const membersGuard = {
    selector: ":matches(FunctionDeclaration[id.name=/^use[A-Z]/] > BlockStatement > ReturnStatement, VariableDeclarator[id.name=/^use[A-Z]/] > ArrowFunctionExpression) > ObjectExpression[properties.length>10]",
    message: 'A use* composable returns at most 10 members: split it by concern instead of growing the object.',
};

const composableFolders = ['assets/vue/application/', 'assets/vue/infrastructure/', 'assets/vue/presentation/composables/'];

export const wideComposables = {
    'assets/vue/application/useTaskActions.ts': 'every write on a task',
    'assets/vue/infrastructure/useApi.ts': 'every way to call the server',
    'assets/vue/application/useSelection.ts': 'the selection of tasks',
    'assets/vue/application/useDates.ts': 'every date the app shows',
};

export const wrongImports = {
    'assets/vue/domain/mysteries/clues.ts': ['i18n/index.ts'],
    'assets/vue/domain/mysteries/furniture.ts': ['presentation/icons.ts'],
    'assets/vue/presentation/pages/MysteriesPage.vue': ['infrastructure/useApi.ts'],

    'assets/vue/domain/herbarium/catalog.ts': ['herbarium/species.json'],

    'assets/vue/presentation/components/tasks/BrainDumpButton.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/components/tasks/FreshStartSheet.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/components/tasks/LowEnergyChip.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/components/tasks/ParentSheet.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/components/tasks/SubtaskChecklist.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/components/tasks/TaskEditor.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/components/tasks/WrapUpDay.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/components/tasks/BulkBar.vue': ['infrastructure/useApi.ts', 'infrastructure/pendingDeletes.ts'],
    'assets/vue/presentation/components/tasks/DayBudget.vue': ['infrastructure/device/storage.ts'],

    'assets/vue/presentation/components/friends/GoalDialog.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/components/settings/ApiTokenSettings.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/pages/SettingsPage.vue': ['infrastructure/useApi.ts', 'infrastructure/useSession.ts', 'infrastructure/device/storage.ts', 'infrastructure/device/accountStorage.ts'],

    'assets/vue/presentation/pages/DonePage.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/pages/FocusPage.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/pages/FriendsPage.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/pages/GreenhousePage.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/pages/JoinFriendPage.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/pages/MatrixPage.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/pages/ProjectPage.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/pages/TodayPage.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/pages/UpcomingPage.vue': ['infrastructure/useApi.ts'],
    'assets/vue/presentation/pages/InboxSortPage.vue': ['infrastructure/useApi.ts', 'infrastructure/pendingDeletes.ts'],
};

const directions = {
    presentation: () => ({ regex: '^.*/infrastructure(/|$)', message: 'Presentation imports application/, domain/ and i18n/, never infrastructure/.' }),
    application: () => ({ regex: '^.*/presentation(/|$)', message: 'Application imports infrastructure/, domain/ and i18n/, never presentation/.' }),
    infrastructure: (up) => ({ regex: `^${up}(?!domain/)`, message: 'Infrastructure imports domain/, its own folder and packages only.' }),
    i18n: (up) => ({ regex: `^${up}(?!domain/)`, message: 'i18n/ imports domain/, its own folder and packages only.' }),
    domain: (up) => ({ regex: `^(?![.])|^${up}`, message: 'Domain imports domain/ only.' }),
    domainTest: (up) => ({ regex: `^(?![.]|vitest$|vue-i18n$)|^${up}(?!i18n/.*[.]json$|([.][.]/)+tests/Support/)`, message: 'Domain imports domain/ only, and its tests vitest, vue-i18n, the i18n/ JSON files and tests/Support/.' }),
};

const importRules = (path, allowed = []) => {
    const [, , layer, ...below] = path.split('/');
    const direction = layer === 'domain' && path.includes('.test.') ? directions.domainTest : directions[layer];
    const { regex, message } = direction(`([.][.]/){${below.length}}`);
    const except = allowed.length ? `(?!([.][.]/)+(${allowed.join('|').replaceAll('.ts', '[.]ts').replaceAll('.json', '[.]json')})$)` : '';

    return { 'no-restricted-imports': ['error', { patterns: [{ regex: `^${except}(?:${regex})`, message }] }] };
};

const layerImports = Object.keys(directions).filter((name) => name !== 'domainTest').flatMap((layer) => ['*', '*/*', '*/*/*'].flatMap((depth) => {
    const path = `assets/vue/${layer}/${depth}`;
    const block = (suffix, name) => ({ files: [`${path}.${suffix}`], rules: importRules(name) });

    return [block('{js,ts,vue}', path), ...(layer === 'domain' ? [block('test.ts', `${path}.test.ts`)] : [])];
}));

const restrictions = ({ requests = true, stored = true, clock = true, nonNull = true, members = false } = {}) => {
    const guarded = [requests && network, stored && storage].filter(Boolean);
    const syntax = [staleAnswerGuard(writers), ...(clock ? [currentTimeGuard] : []), ...(nonNull ? [nonNullGuard] : []), ...(members ? [membersGuard] : [])];

    return {
        'no-restricted-globals': guarded.length ? ['error', ...guarded.flatMap((guard) => guard.globals)] : 'off',
        'no-restricted-properties': guarded.length ? ['error', ...guarded.flatMap((guard) => guard.properties)] : 'off',
        'no-restricted-syntax': ['error', ...syntax],
        'vue/no-restricted-syntax': ['error', indexKeyedRowGuard, ...syntax],
    };
};

const fileRules = (file) => restrictions({
    requests: !(file in rawNetwork),
    stored: !(file in rawStorage),
    clock: !(file in currentTime),
    members: composableFolders.some((folder) => file.startsWith(folder)) && !(file in wideComposables),
});

const exempted = [...new Set([rawNetwork, rawStorage, currentTime, wideComposables].flatMap(Object.keys))];

export default [
    ...base(tseslint),
    { files: ['assets/**/*.{js,ts,vue}'], rules: restrictions() },
    { files: composableFolders.map((folder) => `${folder}**/*.{js,ts,vue}`), rules: restrictions({ members: true }) },
    ...exempted.map((file) => ({ files: [file], rules: fileRules(file) })),
    ...Object.keys(testFiles).map((file) => ({ files: [file], rules: restrictions({ requests: false, stored: false, clock: false, nonNull: false }) })),
    ...layerImports,
    ...Object.entries(wrongImports).map(([file, allowed]) => ({ files: [file], rules: importRules(file, allowed) })),
];
