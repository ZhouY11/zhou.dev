import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import vercel from '@astrojs/vercel';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { env } from 'node:process';
import { visualizer } from 'rollup-plugin-visualizer';

const deployPlatform = env.DEPLOY_PLATFORM ?? 'local';

const site = env.SITE_URL ?? 'https://zhoudev.com';

const isVercel = deployPlatform === 'vercel';

// https://astro.build/config
export default defineConfig({
  site,

  output: 'static',

  ...(isVercel ? { adapter: vercel() } : {}),

  vite: {
    build: {
      cssTarget: ['safari16.4', 'ios16.4'],
    },
    plugins: [
      tailwindcss(),
      visualizer({
        emitFile: true,
        filename: 'stats.html',
        gzipSize: true,
        brotliSize: true,
      }),
    ],
  },

  integrations: [react(), sitemap()],
});
