import eslintReact from '@eslint-react/eslint-plugin';
import js from '@eslint/js';
import type { Linter } from 'eslint';
import prettierConfig from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const config: Linter.Config[] = [
    {
        ignores: ['coverage/**', 'dist/**', 'node_modules/**', 'public/**', 'keyteki-json-data/**']
    },
    js.configs.recommended,
    {
        files: ['**/*.{js,jsx,mjs,cjs,ts,tsx}'],
        languageOptions: {
            parserOptions: {
                ecmaFeatures: { jsx: true }
            },
            globals: {
                ...globals.node,
                ...globals.es2020
            }
        },
        rules: {
            curly: ['error', 'all'],
            'no-var': 'error',
            'prefer-const': 'error',
            // The new JSX transform doesn't need React in scope, but most components still import it.
            'no-unused-vars': ['error', { caughtErrors: 'none', varsIgnorePattern: '^React$' }],
            // TODO: rules new since ESLint 7, off until the codebase is fixed
            'no-useless-assignment': 'off',
            'preserve-caught-error': 'off'
        }
    },
    {
        files: ['**/*.{ts,tsx}'],
        languageOptions: {
            parser: tseslint.parser
        },
        rules: {
            'no-unused-vars': 'off'
        }
    },
    {
        ...eslintReact.configs.recommended,
        files: ['client/**/*.{js,jsx,ts,tsx}'],
        languageOptions: {
            ...eslintReact.configs.recommended.languageOptions,
            globals: {
                ...globals.browser
            }
        },
        rules: {
            ...eslintReact.configs.recommended.rules,
            // TODO: rules new with @eslint-react, off until the codebase is fixed
            '@eslint-react/set-state-in-effect': 'off',
            '@eslint-react/no-array-index-key': 'off',
            '@eslint-react/naming-convention-ref-name': 'off',
            '@eslint-react/use-state': 'off',
            '@eslint-react/purity': 'off',
            '@eslint-react/no-forward-ref': 'off',
            '@eslint-react/no-unsafe-component-will-receive-props': 'off'
        }
    },
    prettierConfig,
    {
        files: ['test/**/*.{js,jsx,mjs,ts,tsx}'],
        languageOptions: {
            globals: {
                ...globals.vitest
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
    }
];

export default config;
