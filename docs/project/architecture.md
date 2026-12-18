# Zhou.dev Architecture

## Rendering Strategy

The project follows an **Astro-first** architecture.

Use Astro for:

- static pages and layouts
- navigation
- blog/project cards and lists
- Markdown rendering
- taxonomy pages
- SEO metadata
- build-time data/query logic

Use React only where client-side state, lifecycle, or coordinated interaction warrants it. Explain **Why React?** before adding an island. CSS owns normal responsive layout.

Examples of justified React boundaries include:

- `BlackHoleStage` — Three.js lifecycle, scroll narrative, and rendering quality control
- `ProjectShowcase` — selected project state and coordinated updates to the detail view
- `SearchCommand` — coordinated full-text search UI

Do not rewrite static Astro components into React for consistency or practice.

## Component Architecture

### Architecture change — homepage interactions (2026-12-15)

The black-hole scene anchors Zhou.dev's visual identity. Its dark background often has too little detail for refraction to make controls stand out. Use frosted surfaces for legibility and motion to show how a control responds.

- **React Bits** is a core interaction library for expressive motion and effects on brand-led surfaces. Use its React components inside justified islands. Keep static content and simple presentational effects in Astro and CSS. [React Bits](https://reactbits.dev/)
- **CSS** supplies frosted surfaces with translucent fills, borders and backdrop blur. Derive colors from site tokens and keep text legible when blur is unavailable.
- **shadcn/ui (React Aria)** serves lightweight interactions on reading-first pages, such as blog articles and project case studies. Luma remains the visual baseline for those controls. Unstyled accessibility primitives may be used on brand-led surfaces when a control needs them.

#### React Bits source and site wrappers

Install official React Bits components with shadcn and pass `--path src/components/reactbits`. Import them through `@/components/reactbits/`. Reserve this directory for verbatim registry source and companion styles. Prettier and ESLint ignore the entire directory, including new components. When replacing a local imitation, remove it after migrating its callers. [React Bits installation](https://reactbits.dev/get-started/installation)

Keep feature-specific wrappers in the directory that owns them. For example, `SiteCursor` wraps `TargetCursor` in the shared layout and owns cursor selectors and availability. Put site components used across features in `src/components/shared/`. Recheck both the wrapper and file integrity when upgrading registry source.

`GlassCard` wraps the official `SpotlightCard` and supplies the frosted surface, brand tint, and static treatment for reduced motion and non-hover inputs. The homepage project detail, work information panels, and article list each use this surface inside their existing React islands. Callers own content spacing, links, and layout transitions. The article list shares one card across its rows. [React Bits Spotlight Card](https://reactbits.dev/components/spotlight-card)

`BlurHeading` renders the works, projects, writing, and closing section titles as native headings in the initial HTML. When motion is enabled it adds a decorative React Bits `BlurText` reveal as each title enters the viewport. Chinese headings stagger by character and wrap within the available width. Reduced motion uses the plain heading. [React Bits Blur Text](https://reactbits.dev/text-animations/blur-text)

`DecodeLabel` uses the official `DecryptedText` for the English labels above those headings. Labels resolve from left to right on first view. On hover, only glyphs near the pointer scramble and settle as it moves away. The initial HTML and reduced-motion presentation show the original text. [React Bits Decrypted Text](https://reactbits.dev/text-animations/decrypted-text)

`PostExcerpt` derives categories from featured posts and filters the article list by the selected category. Its `PostCategoryFilter` wrapper adapts [React Bits GooeyNav](https://reactbits.dev/components/gooey-nav) to a single-choice filter. The wrapper owns radio semantics, keyboard focus and reduced motion. Keep all articles available in the initial HTML.

Review each component's dependencies and test the wrapper's keyboard behavior when upgrading. Check that selection and focus remain visible without WebGL and with reduced motion. Measure hydration and GPU costs alongside the Three.js scene on desktop and mobile.

### R04 — Homepage project selector

The current `ProjectShowcase` implements selection and keyboard navigation itself. Evaluate the tab and panel behavior independently of the article category filter.

```text
Astro Content Collection (projects)
  → getFeaturedProjects → index.astro → SelectedProjects.astro
  → ProjectShowcase receives ProjectSummary[]
  → accessible selector updates the selected project ID
  → corresponding project detail is shown and links to /projects/:id/
```

Keep project queries and summary generation at build time. The React boundary owns selection and detail transitions. The semantic control owns keyboard behavior, focus and selection announcements. Apply the frosted surface in CSS.

Validate with at least two projects. Check that focus enters and leaves as expected with Tab and Shift+Tab, that arrows follow the control's orientation, and that Home and End work for the tab pattern. Verify accessible names, selection announcements, and tab/panel associations where applicable. Check that transitions preserve focus and that touch, reduced motion, and the CSS fallback keep selection and project links usable.

## Theme Architecture

```text
src/styles/tokens.css — --site-* on :root (fixed dark)
├─ Browser CSS → global.css / @theme inline → Astro, React, shadcn, SVG, materials
└─ Vite → PostCSS + Culori → virtual:site-colors → Canvas, effect props, OG images
```

The site semantic token layer is the source of truth. Tailwind utilities, typography variables, React Bits effects and shadcn variables derive shared UI colors and fonts from it.

### Architecture change — CSS-first colors (2026-12-16)

Author shared solid colors in OKLCH within the sRGB gamut. This replaces the six-digit HEX source requirement. It keeps CSS in control of the palette and gives static renderers a consistent color before hydration. See the [color system](./color-system.md) for token roles, component inputs and validation.

The Vite plugin in `scripts/colors/vite-plugin.ts` reads the source stylesheet. PostCSS extracts declarations and Culori converts validated static colors to 8-bit sRGB. The virtual module exports only the HEX strings and RGB tuples needed by consumers. Changes invalidate the module in the client and server environments. The OG routes and effect wrappers now share this path, removing the OG regular expression and repeated DOM reads.

The cost is a build plugin, a small typed export list and a restricted static color syntax. Scoped overrides and dynamic CSS expressions belong to the browser. A renderer that needs a live local color must resolve it at that boundary. Keep the converter and CSS parser out of the client bundle.

### Architecture change — fixed dark theme (2026-12-09)

The black-hole homepage now defines the whole site's visual direction. The product uses a fixed dark theme on every route, replacing System / Light / Dark switching.

- Render `data-theme="dark"` and `color-scheme: dark` from the initial document.
- Do not read a stored theme preference or follow `prefers-color-scheme`.
- Remove the unused theme switcher and comment-theme observers; the embedded comments use their fixed dark preset.
- Cost: light mode, system-theme following, and existing saved theme preferences are no longer supported. Reintroducing them requires a new product/architecture decision and a full color review.

### Token ownership

- `src/styles/tokens.css` owns `--site-*` colors, typography, radius, and shared material easing. The homepage title ends with an ice blue to Iris Blue to violet gradient. Use solid Iris Blue for selected fills, lighter iris ink for small links and focus, and ice blue for ambient light.
- Use background tiers (`bg`, `bg-elevated`, `bg-muted`), text tiers (`fg`, `fg-secondary`, `fg-muted`, `fg-subtle`), brand/accent colors, and semantic border/status colors. Consolidate near-identical shades rather than adding a token per component.
- Keep the original Inter Variable sans/heading stack and system monospace stack. Do not introduce a second display font family.
- `src/styles/global.css` exposes semantic Tailwind utilities and adapters for the shadcn primitives actually present in the repository. Add chart/sidebar or other adapter families only when a component needs them.
- CSS materials and SVG use the same variables. Opacity and gradient geometry remain local. OG generation retains its existing Noto Sans SC fonts.
- Give each effect prop the format its renderer can consume. Use CSS variables wherever supported and import concrete colors from `virtual:site-colors` when needed. Keep adaptations in site wrappers.
- WebGL shader light/color calculations, syntax highlighting, raster content, and the third-party comment iframe are rendering/content systems, not alternate UI themes. Keep shader art direction separate from UI tokens; DOM overlays and fallbacks still consume site tokens.
- Shared UI must not define literal palettes, legacy `--void-*`/`--text-*`/`--accent-*`/`--hairline-*` aliases, or unused token families.

## Content Architecture

Blog content uses Astro Content Collections.

```text
/blog/
├── tags/
│   └── :tag/
├── series/
│   └── :series/
└── :article/
    ├── tag links
    ├── series navigation
    └── related posts
```

Navigation rules:

- series article → series previous / next
- non-series article → chronological previous / next
- Related Posts follow navigation

Projects also use an Astro Content Collection:

```text
src/content/projects/*.md
        |
        +---- metadata → homepage / projects index
        |
        +---- Markdown body → `/projects/:id/`
```

## SEO Architecture

### Canonical URLs

The production origin is `https://zhoudev.com`. HTTP and `www` requests redirect permanently to HTTPS on the apex domain. Keep one preferred URL for each published page.

- End page paths with one slash. Use lowercase ASCII letters, digits and hyphens for new English slugs. Preserve existing published slugs.
- Keep file and asset paths unchanged, including `/robots.txt`, `/rss.xml`, `/sitemap-index.xml` and `/og/site.png`.
- Keep fragment identifiers for in-page navigation. Omit fragments and tracking parameters from canonical URLs and sitemap entries.

| Resource         | Preferred path                                                 |
| ---------------- | -------------------------------------------------------------- |
| Home and about   | `/`, `/about/`                                                 |
| Blog and article | `/blog/`, `/blog/hello-astro/`                                 |
| Tag and series   | `/blog/tags/react/`, `/blog/series/from-frontend-to-ai-agent/` |
| Project and work | `/projects/unified-approval-workbench/`, `/works/yohoo-park/`  |

### URL generation

1. `astro.config.mjs` uses `SITE_URL` for Astro's `site`, defaulting to the production origin. `DEPLOY_PLATFORM` selects hosting integrations. Keep the same canonical origin across hosts.
2. Navigation, content summaries, Astro templates, React islands and Markdown links should point directly to the preferred page path. Build absolute URLs from the configured site when required.
3. `BaseLayout.astro` resolves the page pathname against `Astro.site`. `SEO.astro` uses that URL for both `rel="canonical"` and `og:url`. Use the same URL for the page in any future structured data.
4. `@astrojs/sitemap` emits the published page URLs. `robots.txt` advertises the sitemap index. Verify that generated RSS article links match the canonical URLs and preserve existing feed GUIDs when changing routes.

### Indexing and release checks

- Allow crawling and indexing of the homepage, about page, published articles, tags, series, projects, works and their public listings. Exclude drafts from generated pages and sitemaps.
- Return HTTP 404 for missing content without a replacement. Keep the standalone 404 template marked `noindex` and outside the sitemap. Redirect a moved page to its equivalent replacement.
- Keep RSS and sitemap files accessible to crawlers. They are discovery endpoints and do not need individual indexing requests.
- After building, compare internal page links, canonical tags, `og:url` and sitemap entries. Check that each sitemap URL resolves directly, has an inbound link and permits indexing. Test nested navigation and check giscus thread identity before changing published article paths.
- After deployment, verify live status codes and inspect affected canonical URLs in Search Console. Expected alternates and redirect sources can remain excluded when their intended destinations are correct.

## Search Architecture

Pagefind provides full-text search.

```text
Markdown
→ Astro static HTML
→ Pagefind post-build indexing
→ `/pagefind/*`
→ SearchCommand
```

Search scope is blog articles only.

Host behavior:

- EdgeOne uses `dist/pagefind`
- Vercel also syncs Pagefind output into `.vercel/output/static/pagefind` when that directory exists
- absence of Vercel output on other hosts is expected and must not fail the build

## Comments

Comments use giscus + GitHub Discussions:

- Astro + native giscus script + vanilla JS
- no React
- mapping strategy: `pathname`
- comments remain outside Pagefind article-body indexing
- production origins stay restricted

## Analytics

Vercel Web Analytics is Vercel-only:

- render it only on Vercel
- do not emit Vercel analytics on EdgeOne
- analytics is not SEO

## OG Images

Open Graph images are generated at build time:

```text
Content Collection
→ OG route
→ image generation
→ static PNG
```

## Deployment Architecture

Hosting provider and canonical website identity are separate concerns.

```text
                        GitHub main
                             |
              +--------------+--------------+
              |                             |
           Vercel                        EdgeOne
              |                             |
DEPLOY_PLATFORM=vercel       DEPLOY_PLATFORM=edgeone
              |                             |
Vercel adapter + Analytics   Plain Astro static output
              |                             |
              +--------------+--------------+
                             |
                         SITE_URL
                             |
                     canonical identity
```

Rules:

- one `main` branch serves all hosting platforms
- do not maintain deployment-specific long-lived branches
- `DEPLOY_PLATFORM` controls provider-specific behavior
- `SITE_URL` controls canonical identity
- both production builds use `https://zhoudev.com` as the [canonical origin](#seo-architecture)
- do not operate two equally public canonical sites
