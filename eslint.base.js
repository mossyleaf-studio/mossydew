import js from '@eslint/js';
import pluginVue from 'eslint-plugin-vue';
import globals from 'globals';

const unused = ['error', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }];

const typescript = (tseslint) => [
    {
        files: ['**/*.{ts,mts,cts}'],
        languageOptions: { parser: tseslint.parser },
    },
    {
        files: ['**/*.vue'],
        languageOptions: { parserOptions: { parser: { js: tseslint.parser, ts: tseslint.parser } } },
    },
    {
        files: ['**/*.{ts,mts,cts,vue}'],
        plugins: { '@typescript-eslint': tseslint.plugin },
        rules: {
            'no-undef': 'off',
            'getter-return': 'off',
            'no-redeclare': 'off',
            'no-unused-vars': 'off',
            '@typescript-eslint/no-unused-vars': unused,
        },
    },
];

export default (tseslint) => [
    { ignores: ['vendor/**', 'public/**', 'var/**', '**/playwright-report/**', '**/test-results/**'] },
    js.configs.recommended,
    ...pluginVue.configs['flat/recommended'],
    {
        languageOptions: { globals: { ...globals.browser, ...globals.node } },
        rules: {
            'no-unused-vars': unused,
            'vue/multi-word-component-names': 'off',
            'vue/no-v-html': 'error',
            'vue/html-indent': 'off',
            'vue/html-self-closing': 'off',
            'vue/max-attributes-per-line': 'off',
            'vue/singleline-html-element-content-newline': 'off',
            'vue/multiline-html-element-content-newline': 'off',
            'vue/first-attribute-linebreak': 'off',
            'vue/html-closing-bracket-newline': 'off',
            'vue/html-closing-bracket-spacing': 'off',
            'vue/attributes-order': 'off',
        },
    },
    ...(tseslint ? typescript(tseslint) : []),
];
