# Zhou.dev Project Context

Last updated 2026-12-11 for the homepage interaction architecture.

## Current State

Zhou.dev is an Astro-based personal technical blog and portfolio. The site is Chinese-first and uses React only for justified interactive islands.

Current visual product decision:

- The homepage is Zhou.dev's primary personal-brand surface. The black hole defines the site's visual direction and anchors the homepage effects.
- React Bits provides expressive motion and Liquid Glass UI provides glass controls as the site's core interaction libraries. The homepage project selector (R04) is the first candidate for applying the [component architecture](./architecture.md#architecture-change--homepage-interaction-libraries-2026-12-11).
- All routes use a fixed dark theme; there is no theme switcher or system/light mode.
- The deep-space backgrounds, lavender brand color, and ice-blue accents from the homepage replace the former Zinc color baseline.
- Original Inter typography remains the baseline. shadcn/ui (React Aria) and its Luma style serve lightweight controls on reading-first pages.
- Shared UI colors and fonts have one source: `--site-*` semantic tokens in `src/styles/tokens.css`.

Current production:

- Hosting: Vercel
- URL: `https://zhou-dev.vercel.app`
- Search Console property: current Vercel URL

New domain:

- Domain: `zhoudev.com`
- Registration: complete
- Real-name verification: complete
- `ServerHold`: removed
- Domain service status: `OK`
- ICP filing: not completed

Migration target:

- Tencent EdgeOne Makers
- Vercel remains available as backup / preview infrastructure during migration

## Current Stage

Stage 9 — Multi-platform Deployment & Domain Migration is in progress.

Planned split:

- 9.0 Multi-platform Deployment Foundation
- 9.1 EdgeOne deployment validation + ICP preparation
- 9.2 `zhoudev.com` production cutover
- 9.3 Search Console / SEO migration

## Stage 9 Implementation Status

Current deployment model:

```text
DEPLOY_PLATFORM
→ controls hosting-specific behavior

SITE_URL
→ controls canonical website identity
```

During migration validation:

```text
DEPLOY_PLATFORM=edgeone
SITE_URL=https://zhou-dev.vercel.app
```

Do **not** switch `SITE_URL` to `https://zhoudev.com` before production cutover.

Vercel-specific behavior:

- `@astrojs/vercel` is enabled only for Vercel builds
- Vercel Web Analytics is rendered only on Vercel deployments

EdgeOne behavior:

- use plain Astro static output where possible
- output directory: `dist`
- EdgeOne deployment has succeeded
- first successful deployment used Node `22.21.1` and produced an engine mismatch warning
- EdgeOne build environment is configured to Node 24.x
- pnpm `10.27.0` has been installed explicitly and successfully

Expected EdgeOne install/build:

```text
npm install --global pnpm@10.27.0 && pnpm install --frozen-lockfile
pnpm build
output: dist
```

## Runtime Baseline

```json
{
  "engines": {
    "node": "24.x"
  },
  "packageManager": "pnpm@10.27.0"
}
```

Do not lower this baseline to match a hosting provider default.

TypeScript/runtime separation:

- `tsconfig.json` → Astro / React / browser application code
- `tsconfig.node.json` → `astro.config.mjs` and Node build tooling

Node tooling may use explicit Node imports:

```js
import { env } from 'node:process';
```

Checked `.mjs` files use JSDoc types when necessary instead of disabling `checkJs`.

App-side deployment environment typing lives in `src/env.d.ts`.

## Migration Constraints

Until production cutover, keep public SEO identity on the current Vercel URL.

Do not prematurely migrate:

- Canonical URLs
- Sitemap URLs
- robots.txt Sitemap reference
- RSS URLs / GUID behavior
- `og:url`
- absolute OG image URLs
- giscus production origin
- Google Search Console

The final domain cutover should be coordinated as one controlled migration.
