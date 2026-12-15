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

### Architecture change — homepage interaction libraries (2026-12-11)

The homepage expresses Zhou.dev's personal brand through the black-hole scene, which remains the primary visual language and the center of its effects. Liquid glass controls carry that visual language into interactive surfaces, and motion supports the scene's narrative and the user's actions.

- **React Bits** is a core interaction library for expressive motion and effects on brand-led surfaces. Use its React components inside justified islands. Keep static content and simple presentational effects in Astro and CSS. [React Bits](https://reactbits.dev/)
- **Liquid Glass UI** is a core interaction library for glass controls on the homepage and other brand-led surfaces. Use it for controls where refraction and glass feedback serve the interaction. [Liquid Glass UI](https://liquidglass.onemorethink.dev/)
- **shadcn/ui (React Aria)** serves lightweight interactions on reading-first pages, such as blog articles and project case studies. Luma remains the visual baseline for those controls. Unstyled accessibility primitives may be used on brand-led surfaces when a control needs them.

Bring in individual source components as needed and adapt their styling to the shared site tokens. The shadcn CLI can copy registry source from either library. [React Bits installation](https://reactbits.dev/get-started/installation) · [Liquid Glass UI installation](https://liquidglass.onemorethink.dev/docs/installation)

#### React Bits source and site wrappers

Install official React Bits components with shadcn and pass `--path src/components/reactbits`. Import them through `@/components/reactbits/`. Reserve this directory for verbatim registry source and companion styles. Prettier and ESLint ignore the entire directory, including new components. When replacing a local imitation, remove it after migrating its callers. [React Bits installation](https://reactbits.dev/get-started/installation)

Keep feature-specific wrappers in the directory that owns them. For example, `SiteCursor` wraps `TargetCursor` in the shared layout and owns cursor selectors and availability. Put site components used across features in `src/components/shared/`. Recheck both the wrapper and file integrity when upgrading registry source.

`GlassCard` wraps the official `SpotlightCard` and supplies the frosted surface, brand tint, and static treatment for reduced motion and non-hover inputs. The homepage project detail, work information panels, and article list each use this surface inside their existing React islands. Callers own content spacing, links, and layout transitions. The article list shares one card across its rows. [React Bits Spotlight Card](https://reactbits.dev/components/spotlight-card)

`BlurHeading` renders the works, projects, writing, and closing section titles as native headings in the initial HTML. When motion is enabled it adds a decorative React Bits `BlurText` reveal as each title enters the viewport. Chinese headings stagger by character and wrap within the available width. Reduced motion uses the plain heading. [React Bits Blur Text](https://reactbits.dev/text-animations/blur-text)

`DecodeLabel` uses the official `DecryptedText` for the English labels above those headings. Labels resolve from left to right on first view. On hover, only glyphs near the pointer scramble and settle as it moves away. The initial HTML and reduced-motion presentation show the original text. [React Bits Decrypted Text](https://reactbits.dev/text-animations/decrypted-text)

The migration adds source maintenance and per-component dependency review. Liquid Glass UI uses WebGL2 and ships CSS fallback behavior. Measure its hydration, main-thread and GPU costs alongside the Three.js scene on desktop and mobile. Verify readable controls and focus indicators with the CSS fallback, reduced motion, and failed enhancement. Keep core content and destination links available in Astro-rendered HTML. [Liquid Glass UI rendering and fallback](https://liquidglass.onemorethink.dev/)

### R04 — Homepage project selector

The current `ProjectShowcase` implements selection and keyboard navigation itself. R04 is the first candidate for applying the new component architecture. Choose the behavior primitive and glass treatment before implementing the migration.

```text
Astro Content Collection (projects)
  → getFeaturedProjects → index.astro → SelectedProjects.astro
  → ProjectShowcase receives ProjectSummary[]
  → accessible selector updates the selected project ID
  → corresponding project detail is shown and links to /projects/:id
```

Keep project queries and summary generation at build time. The React boundary owns selection and detail transitions. The semantic control owns keyboard behavior, focus, and selection announcements. Liquid Glass UI supplies the glass treatment and React Bits may enhance transitions within the island.

`GlassTabs` implements a segmented control with radio-group semantics through the beta UI SDK. If the project selector retains tab-and-panel semantics, evaluate `GlassLens` on top of an accessible tabs primitive. Consider `GlassTabs` if the design explicitly adopts a segmented selector with a separate detail view. Verify the selected component's actual behavior before replacing the current control. [Liquid Glass UI Tabs](https://liquidglass.onemorethink.dev/docs/tabs)

Validate with at least two projects. Check that focus enters and leaves as expected with Tab and Shift+Tab, that arrows follow the control's orientation, and that Home and End work for the tab pattern. Verify accessible names, selection announcements, and tab/panel associations where applicable. Check that transitions preserve focus and that touch, reduced motion, and the CSS fallback keep selection and project links usable.

## Theme Architecture

```text
<html data-theme="dark"> (fixed)
        ↓
src/styles/tokens.css — --site-* semantic tokens
        ↓
Astro / React UI, CSS materials, SVG / Canvas, build-time OG images
        ↓
Tailwind utilities / typography / component library styling
```

The site semantic token layer is the source of truth. Tailwind utilities, typography variables, React Bits effects, Liquid Glass UI controls, and shadcn variables derive shared UI colors and fonts from it.

### Architecture change — fixed dark theme (2026-12-09)

The black-hole homepage now defines the whole site's visual direction. The product uses a fixed dark theme on every route, replacing System / Light / Dark switching.

- Render `data-theme="dark"` and `color-scheme: dark` from the initial document.
- Do not read a stored theme preference or follow `prefers-color-scheme`.
- Remove the unused theme switcher and comment-theme observers; the embedded comments use their fixed dark preset.
- Cost: light mode, system-theme following, and existing saved theme preferences are no longer supported. Reintroducing them requires a new product/architecture decision and a full color review.

### Token ownership

- `src/styles/tokens.css` owns `--site-*` colors, typography, radius, and shared material easing. The new deep-space/lavender palette takes precedence over the former Zinc palette.
- Use background tiers (`bg`, `bg-elevated`, `bg-muted`), text tiers (`fg`, `fg-secondary`, `fg-muted`, `fg-subtle`), brand/accent colors, and semantic border/status colors. Consolidate near-identical shades rather than adding a token per component.
- Keep the original Inter Variable sans/heading stack and system monospace stack. Do not introduce a second display font family.
- `src/styles/global.css` exposes semantic Tailwind utilities and adapters for the shadcn primitives actually present in the repository. Add chart/sidebar or other adapter families only when a component needs them.
- CSS materials and SVG use the same variables; opacity and gradient geometry remain local. Canvas resolves the computed variables when initialized or resized. OG generation reads the same token file at build time and retains its existing Noto Sans SC fonts.
- Keep leaf colors consumed by Canvas and OG as six-digit sRGB hex; derived semantic tokens can use aliases or color mixing. The OG bridge fails the build if a required leaf token is missing or invalid.
- WebGL shader light/color calculations, syntax highlighting, raster content, and the third-party comment iframe are rendering/content systems, not alternate UI themes. Keep shader art direction separate from UI tokens; DOM overlays and fallbacks still consume site tokens.
- Shared UI must not define literal palettes, legacy `--void-*`/`--text-*`/`--accent-*`/`--hairline-*` aliases, or unused token families.

## Content Architecture

Blog content uses Astro Content Collections.

```text
/blog
├── tags/
│   └── :tag
├── series/
│   └── :series
└── article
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
        +---- Markdown body → `/projects/:id`
```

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
- during migration validation, `SITE_URL` remains the Vercel URL
- after cutover, both hosts should use `https://zhoudev.com` as canonical identity
- do not operate two equally public canonical sites
