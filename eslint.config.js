import tseslint from 'typescript-eslint';
import base from './eslint.base.js';
import rules from './rules.json' with { type: 'json' };

const inputLike = '^(input|select|textarea|Base(Select|DatePicker)|(Autocomplete|ColorField|Combobox|Editable|TagsInput|PinInput)(Root|Input)|(Checkbox|Switch|RadioGroup|ToggleGroup|Select|Slider|NumberField|DatePicker|DateRangePicker|DateField|DateRangeField|TimeField|TimeRangeField|ColorSlider|ColorArea|MonthPicker|MonthRangePicker|YearPicker|YearRangePicker|Rating|CheckboxGroup|Listbox)Root|NumberFieldInput|Toggle|SubtaskChecklist|QuadrantPicker|DurationChips|TaskComposer|SubtaskComposer)$';
const indexKeyedRow = "VElement:has(> VStartTag:has(VAttribute[key.name.name='for']):has(VAttribute[key.argument.name='key'][value.expression.name=/^(i|idx|index|.*Index)$/]))";
const indexKeyedRowGuard = {
    selector: `${indexKeyedRow}:matches([rawName=/${inputLike}/], :has(VElement[rawName=/${inputLike}/]))`,
    message: 'A row that holds inputs needs a stable :key (an id or a key made when the row is added), never its v-for index: removing a row would leave what was typed on the wrong one.',
};

const staleAnswerGuard = {
    selector: "AssignmentExpression[left.property.name='value'][right.type='AwaitExpression']:not([right.argument.callee.object.name='api'][right.argument.callee.property.name=/^(post|put|patch|del)$/])",
    message: 'Load through useApi().load, which drops stale answers (api.load); never assign an awaited result to .value.',
};

const currentTimeGuard = {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message: 'Take the current day or time from useDates() (composables/useDates.ts), never new Date().',
};

const banned = (names, message) => ({
    globals: names.map((name) => ({ name, message })),
    properties: names.flatMap((property) => ['window', 'globalThis'].map((object) => ({ object, property, message }))),
});

const network = banned(['fetch', 'XMLHttpRequest'], 'Call the server through useApi (composables/useApi.ts).');
const storage = banned(['localStorage', 'sessionStorage'], 'Go through withStorage (device/storage.ts), which survives a browser that refuses storage.');

const rawNetwork = {
    'assets/vue/composables/useApi.ts': 'the one place that sends requests',
};

const rawStorage = {
    'assets/vue/device/storage.ts': 'the storage module itself',
};

const currentTime = {
    'assets/vue/composables/useDates.ts': 'the clock every other file reads',
};

const testFiles = {
    'assets/**/*.test.{js,ts}': 'tests stub the network, the storage and the clock',
};

const untypedComponents = rules.untypedFront.filter((file) => file.endsWith('.vue'));
const uncheckedByVueTsc = { 'no-undef': 'error', 'no-redeclare': 'error', 'getter-return': 'error' };

const restrictions = ({ requests = true, stored = true, clock = true } = {}) => {
    const guarded = [requests && network, stored && storage].filter(Boolean);
    const syntax = [staleAnswerGuard, ...(clock ? [currentTimeGuard] : [])];

    return {
        'no-restricted-globals': guarded.length ? ['error', ...guarded.flatMap((guard) => guard.globals)] : 'off',
        'no-restricted-properties': guarded.length ? ['error', ...guarded.flatMap((guard) => guard.properties)] : 'off',
        'no-restricted-syntax': ['error', ...syntax],
        'vue/no-restricted-syntax': ['error', indexKeyedRowGuard, ...syntax],
    };
};

const exempt = (files, options) => Object.keys(files).map((file) => ({ files: [file], rules: restrictions(options) }));

export default [
    ...base(tseslint),
    ...(untypedComponents.length ? [{ files: untypedComponents, rules: uncheckedByVueTsc }] : []),
    { files: ['assets/**/*.{js,ts,vue}'], rules: restrictions() },
    ...exempt(rawNetwork, { requests: false }),
    ...exempt(rawStorage, { stored: false }),
    ...exempt(currentTime, { clock: false }),
    ...exempt(testFiles, { requests: false, stored: false, clock: false }),
];
