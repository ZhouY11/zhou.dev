import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import vercel from '@astrojs/vercel';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { env } from 'node:process';
import { visualizer } from 'rollup-plugin-visualizer';

import { siteColors } from './scripts/colors/vite-plugin.ts';

const deployPlatform = env.DEPLOY_PLATFORM ?? 'local';

const site = env.SITE_URL ?? 'https://zhoudev.com';

const isVercel = deployPlatform === 'vercel';
const analyze = env.ANALYZE === 'true';

// Match Three's ESM files before the renderer can pull core into its own chunk.
const threeGroups = [
  { name: 'three-core', test: /\/three\/build\/three\.core\.js$/, priority: 10 },
  { name: 'three-webgl', test: /\/three\/build\/three\.module\.js$/ },
];

// https://astro.build/config
export default defineConfig({
  site,

  output: 'static',

  ...(isVercel ? { adapter: vercel() } : {}),

  vite: {
    build: {
      cssTarget: ['safari16.4', 'ios16.4'],
    },
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: { codeSplitting: { groups: threeGroups } },
          },
        },
      },
    },
    plugins: [
      tailwindcss(),
      siteColors(),
      analyze && {
        ...visualizer({
          filename: '.astro/stats.html',
          gzipSize: true,
          brotliSize: true,
        }),
        apply: 'build',
        applyToEnvironment: (environment) => environment.name === 'client',
      },
    ],
  },

  integrations: [react(), sitemap()],
});
