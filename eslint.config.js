import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

// Shared between the JS and TS blocks below so .ts/.tsx files lint by the
// same rules as .js/.jsx — the only difference is which no-unused-vars
// implementation runs (the core rule misreports type-only identifiers in
// TS, so TS files swap it for @typescript-eslint's with the same options).
const unusedVarsOptions = { varsIgnorePattern: '^[A-Z_]' }

const sharedPlugins = {
  'react-hooks': reactHooks,
  'react-refresh': reactRefresh,
}

const sharedRules = {
  ...reactHooks.configs.recommended.rules,
  'react-refresh/only-export-components': [
    'warn',
    { allowConstantExport: true },
  ],
}

export default [
  // ref_components/ is gitignored scratch (raw .tsx downloads from 21st.dev/shadcn,
  // see CLAUDE.md) — never shipped, and full of unresolvable `@/…` imports.
  { ignores: ['dist', 'ref_components'] },
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    plugins: sharedPlugins,
    rules: {
      ...js.configs.recommended.rules,
      ...sharedRules,
      'no-unused-vars': ['error', unusedVarsOptions],
    },
  },
  // TypeScript (incremental: .ts/.tsx coexist with the .js/.jsx above).
  // typescript-eslint's `recommended` set is scoped to these files only, so
  // JS files lint exactly as before. Order matters: ESLint's own recommended
  // rules come first so typescript-eslint's `eslint-recommended` overrides
  // (which turn off core rules like no-undef that TS already checks better)
  // win over them.
  { files: ['**/*.{ts,tsx}'], ...js.configs.recommended },
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: ['**/*.{ts,tsx}'],
  })),
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parser: tseslint.parser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    plugins: sharedPlugins,
    rules: {
      ...sharedRules,
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': ['error', unusedVarsOptions],
    },
  },
]
