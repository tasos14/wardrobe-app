import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { noComments } from './tools/eslint/no-comments.mjs';

export default defineConfig(
  globalIgnores([
    '**/dist/',
    '**/coverage/',
    '**/.expo/',
    '**/expo-env.d.ts',
    '**/*.generated.*',
    'apps/mobile/android/',
    'apps/mobile/ios/',
  ]),
  {
    files: ['**/*.{js,cjs,mjs,jsx,ts,cts,mts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended, prettier],
    linterOptions: { noInlineConfig: true },
    languageOptions: {
      globals: globals.node,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { local: { rules: { 'no-comments': noComments } } },
    rules: { 'local/no-comments': 'error' },
  },
  {
    files: ['**/*.{js,cjs}'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    files: ['apps/mobile/jest.setup.js'],
    languageOptions: { globals: globals.jest },
  },
  {
    files: ['apps/mobile/.maestro/scripts/*.js'],
    languageOptions: {
      globals: { EMAIL: 'readonly', http: 'readonly', json: 'readonly', output: 'writable' },
    },
  },
  {
    files: ['apps/mobile/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
  },
);
