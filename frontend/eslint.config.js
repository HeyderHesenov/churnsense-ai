import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import jsxA11y from 'eslint-plugin-jsx-a11y-x';
import reactHooks from 'eslint-plugin-react-hooks';
import security from 'eslint-plugin-security';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Every string a page shows is rendered as text: no way for HTML in.
const HTML = 'Render text, never HTML.';
const htmlSinks = [
  { property: 'innerHTML', message: HTML },
  { property: 'outerHTML', message: HTML },
  { property: 'insertAdjacentHTML', message: HTML },
  { object: 'document', property: 'write', message: HTML },
  { object: 'document', property: 'writeln', message: HTML },
];
// The browser keeps UI preferences only, through lib/preferences.
const STORAGE = 'Use lib/preferences: UI preferences only.';
const storage = [
  { object: 'window', property: 'localStorage', message: STORAGE },
  { object: 'window', property: 'sessionStorage', message: STORAGE },
  { object: 'globalThis', property: 'localStorage', message: STORAGE },
  { object: 'globalThis', property: 'sessionStorage', message: STORAGE },
];

export default defineConfig(
  {
    ignores: [
      'dist',
      'node_modules',
      'playwright-report',
      'test-results',
      'src/api/schema.d.ts',
      'src/api/v2.schema.d.ts',
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  reactHooks.configs.flat.recommended,
  jsxA11y.configs.strict,
  security.configs.recommended,
  {
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: HTML },
        // The same prop passed in an object: a spread, or createElement's props.
        { selector: "Property[key.name='dangerouslySetInnerHTML']", message: HTML },
        { selector: "Property[key.value='dangerouslySetInnerHTML']", message: HTML },
      ],
      'no-restricted-properties': ['error', ...htmlSinks, ...storage],
      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: STORAGE },
        { name: 'sessionStorage', message: STORAGE },
      ],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // `onClick={() => setOpen(true)}` is how React handlers read; a void
      // value used anywhere else is still an error.
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      // Index access into typed tuples and records is checked by noUncheckedIndexedAccess.
      'security/detect-object-injection': 'off',
    },
  },
  {
    // The one module that may touch storage, and tests, which reset it.
    files: ['src/lib/preferences.ts', 'src/**/*.test.{ts,tsx}', 'src/test/**'],
    rules: { 'no-restricted-properties': ['error', ...htmlSinks] },
  },
  {
    files: ['**/*.config.{js,ts}', 'e2e/**'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['e2e/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        ...['timers', 'node:timers', 'timers/promises', 'node:timers/promises'].map((name) => ({
          name,
          message: 'A fixed wait: wait for what has to happen (e2e/fixtures.ts).',
        })),
      ],
      'no-restricted-syntax': [
        'error',
        {
          // A part of a name finds the section named after the field too.
          selector:
            "CallExpression[callee.property.name='getByLabel'][arguments.0.type='Literal'][arguments.1=undefined]:not([arguments.0.regex])",
          message:
            "Name the whole label: getByLabel('…', { exact: true }), or by role when the label holds the field.",
        },
        {
          // The next field of the form is a field too.
          selector:
            "CallExpression[callee.property.name='getByRole'][arguments.0.value=/^(textbox|combobox|spinbutton|checkbox|radio)$/][arguments.1=undefined]",
          message: "Name the field: getByRole('…', { name: '…' }).",
        },
        {
          // Too short on a slow computer, and wasted on a fast one.
          selector:
            "MemberExpression[property.name='waitForTimeout'], MemberExpression[property.value='waitForTimeout']",
          message:
            'Wait for what has to happen (settled, readEnded, expect.poll). That nothing happens is seen on the page’s own clock: timePasses in e2e/fixtures.ts.',
        },
        {
          selector:
            "CallExpression:matches([callee.name='setTimeout'], [callee.object.name=/^(window|globalThis|global|self)$/][callee.property.name='setTimeout']):not([arguments.1.value=0])",
          message:
            'The same fixed wait, written by hand. A late answer has its own helper: e2e/late.ts.',
        },
      ],
    },
  },
  // Plain JavaScript (this file) is in no TypeScript project: lint it without
  // types. Last, so no rule above switches a typed rule back on for it.
  { files: ['**/*.js'], extends: [tseslint.configs.disableTypeChecked] },
);
