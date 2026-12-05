const js = require('@eslint/js');
const globals = require('globals');
const react = require('eslint-plugin-react');
const reactHooks = require('eslint-plugin-react-hooks');
const prettier = require('eslint-plugin-prettier');
const eslintConfigPrettier = require('eslint-config-prettier');
const { fixupPluginRules } = require('@eslint/compat');

const reactPlugin = fixupPluginRules(react);
const prettierPlugin = fixupPluginRules(prettier);

module.exports = [
    {
        ignores: [
            'coverage/**',
            'dist/**',
            'public/**',
            'node_modules/**',
            '**/*.ts',
            '**/*.mjs',
            '**/*.cjs'
        ]
    },
    {
        files: ['**/*.{js,jsx,tsx}'],
        ...js.configs.recommended
    },
    {
        files: ['**/*.{js,jsx,tsx}'],
        plugins: {
            react: reactPlugin
        },
        languageOptions: {
            ecmaVersion: 11,
            sourceType: 'module',
            parserOptions: {
                ecmaFeatures: {
                    jsx: true
                }
            },
            globals: {
                ...globals.node,
                ...globals.es2015
            }
        },
        settings: {
            react: {
                version: 'detect'
            }
        },
        rules: {
            ...react.configs.recommended.rules,
            'react/prop-types': 'off',
            // ESLint 9+ flags unused catch bindings. The previous config did not.
            'no-unused-vars': ['error', { caughtErrors: 'none' }],
            'preserve-caught-error': 'off',
            'no-useless-assignment': 'off'
        }
    },
    {
        files: ['**/*.{js,jsx,tsx}'],
        ignores: ['test/**'],
        plugins: {
            'react-hooks': reactHooks
        },
        languageOptions: {
            globals: {
                ...globals.browser
            }
        },
        rules: {
            'react-hooks/rules-of-hooks': 'error',
            'react-hooks/exhaustive-deps': 'warn'
        }
    },
    {
        files: ['test/**/*.{js,jsx,tsx}'],
        languageOptions: {
            globals: {
                ...globals.es2020,
                afterAll: 'readonly',
                afterEach: 'readonly',
                beforeAll: 'readonly',
                beforeEach: 'readonly',
                describe: 'readonly',
                expect: 'readonly',
                globalThis: 'readonly',
                it: 'readonly',
                vi: 'readonly'
            }
        },
        rules: {
            'no-restricted-syntax': [
                'error',
                {
                    selector: 'MemberExpression[object.name="describe"][property.name="only"]',
                    message: 'Remove focused test (describe.only)'
                },
                {
                    selector: 'MemberExpression[object.name="it"][property.name="only"]',
                    message: 'Remove focused test (it.only)'
                }
            ]
        }
    },
    {
        files: ['**/*.{js,jsx,tsx}'],
        plugins: {
            prettier: prettierPlugin,
            react: reactPlugin
        },
        rules: {
            ...eslintConfigPrettier.rules,
            'prettier/prettier': 'error'
        }
    },
    {
        files: ['**/*.{js,jsx,tsx}'],
        ignores: ['test/**'],
        rules: {
            curly: ['error', 'all']
        }
    }
];
