import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** domain・application で使えないブラウザの機能（08-architecture.md §8.2） */
const BROWSER_GLOBALS = [
  'window', 'document', 'navigator', 'globalThis', 'self', 'localStorage', 'sessionStorage', 'indexedDB',
  'fetch', 'Worker', 'AudioContext', 'AudioWorkletNode', 'OfflineAudioContext', 'MediaStream',
  'MediaRecorder', 'requestAnimationFrame', 'setTimeout', 'setInterval', 'performance', 'crypto',
].map((name) => ({ name, message: 'domain・application ではブラウザAPIを使わず、ポート経由にしてください' }));

const OUTER_LAYERS = (layers: string[]) =>
  layers.map((l) => ({ group: [`**/${l}/**`, `../${l}/*`, `../../${l}/*`], message: `この層から ${l} には依存できません` }));

export default tseslint.config(
  { ignores: ['dist/', '.wrangler/', '.cloudflare/', 'node_modules/', 'test-results/', 'playwright-report/', 'docs/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    files: ['src/domain/**/*.ts'],
    ignores: ['src/**/*.test.ts'],
    rules: {
      'no-restricted-globals': ['error', ...BROWSER_GLOBALS],
      'no-restricted-imports': ['error', {
        paths: ['react', 'react-dom', 'idb', 'fflate'].map((name) => ({ name, message: 'domain は外部ライブラリに依存しません' })),
        patterns: OUTER_LAYERS(['application', 'infrastructure', 'presentation', 'composition']),
      }],
    },
  },
  {
    files: ['src/application/**/*.ts'],
    ignores: ['src/**/*.test.ts'],
    rules: {
      'no-restricted-globals': ['error', ...BROWSER_GLOBALS],
      'no-restricted-imports': ['error', {
        paths: ['react', 'react-dom', 'idb', 'fflate'].map((name) => ({ name, message: 'application は外部ライブラリに依存しません' })),
        patterns: OUTER_LAYERS(['infrastructure', 'presentation', 'composition']),
      }],
    },
  },
  {
    files: ['src/presentation/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: OUTER_LAYERS(['infrastructure', 'composition']) }],
    },
  },
  {
    files: ['src/infrastructure/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: OUTER_LAYERS(['presentation', 'composition']) }],
    },
  },
  {
    files: ['*.config.ts', 'scripts/**/*.ts', 'tests/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['public/**/*.js'],
    languageOptions: { sourceType: 'script', globals: globals.browser },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
);
