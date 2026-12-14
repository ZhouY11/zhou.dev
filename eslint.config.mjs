// @ts-check

import js from '@eslint/js';
import astro from 'eslint-plugin-astro';
import perfectionist from 'eslint-plugin-perfectionist';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig([
  {
    ignores: ['dist/**', '.astro/**', 'node_modules/**'],
  },

  // JavaScript / TypeScript
  {
    files: ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],

    extends: [js.configs.recommended, tseslint.configs.recommended],
  },

  // Astro
  ...astro.configs.recommended,
  ...astro.configs['jsx-a11y-recommended'],

  // React
  {
    files: ['**/*.{jsx,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
  },

  // Common project rules
  {
    plugins: {
      perfectionist,
    },

    rules: {
      'perfectionist/sort-imports': [
        'error',
        {
          type: 'natural',
          order: 'asc',
          newlinesBetween: 1,
          sortSideEffects: false,

          groups: [
            'type-import',

            ['value-builtin', 'value-external'],

            'value-internal',

            ['value-parent', 'value-sibling', 'value-index'],

            'side-effect',

            'side-effect-style',

            'style',

            'unknown',
          ],
        },
      ],

      'perfectionist/sort-named-imports': [
        'error',
        {
          type: 'natural',
          order: 'asc',
        },
      ],
    },
  },

  // Preserve Liquid Glass UI registry source for upstream updates.
  {
    files: ['src/components/liquid-glass/**/*.{ts,tsx}'],
    rules: {
      'no-useless-assignment': 'off',
      'perfectionist/sort-imports': 'off',
      'perfectionist/sort-named-imports': 'off',
      'prefer-const': 'off',
      'react-hooks/refs': 'off',
    },
  },
  // Preserve official React Bits registry source for upstream updates.
  {
    files: ['src/components/reactbits/{BlurText,Magnet,SpotlightCard,TargetCursor,TextType}.tsx'],
    rules: {
      'perfectionist/sort-named-imports': 'off',
      'react-hooks/refs': 'off',
    },
  },
  {
    files: ['src/components/reactbits/{BlurText,TextType}.tsx'],
    rules: { 'react-hooks/set-state-in-effect': 'off' },
  },
  {
    files: ['src/components/reactbits/TextType.tsx'],
    rules: { 'perfectionist/sort-imports': 'off' },
  },
  {
    files: ['src/components/reactbits/StarBorder.tsx'],
    rules: { 'no-useless-assignment': 'off', 'react-hooks/refs': 'off' },
  },
  {
    files: ['src/components/reactbits/DecryptedText.tsx'],
    rules: {
      'perfectionist/sort-imports': 'off',
      'perfectionist/sort-named-imports': 'off',
    },
  },
]);
