# Zhou.dev Agent Instructions

## Architecture

- Follow **Astro-first** architecture.
- Keep static content, layouts, navigation, cards, lists, Markdown rendering, SEO metadata, and build-time logic in Astro.
- Introduce React only when a feature genuinely requires client-side state, lifecycle, coordinated interaction, or a complex interactive primitive.
- Before introducing a new React island, explain **Why React?**
- Keep static Astro UI in Astro even when a React library offers a similar component.
- Use React Bits for expressive motion and CSS for frosted surfaces. Follow the [component architecture](docs/project/architecture.md#architecture-change--homepage-interactions-2026-12-15).
- Use shadcn/ui (React Aria) for lightweight controls on reading-first pages. Reuse accessible behavior primitives where needed for keyboard navigation, focus management, and semantics.
- CSS owns normal responsive layout.
- Use site semantic tokens as the theme source of truth. All component library styling adapts to those tokens.
- The site is dark-only, led by the black-hole homepage. Do not add theme switching or system/light theme behavior.
- Define shared UI colors and fonts in `src/styles/tokens.css` using `--site-*`. Follow the [color system](docs/project/color-system.md) for sRGB-gamut OKLCH, semantic CSS and static HEX/RGB imports from `virtual:site-colors`.
- Preserve the Chinese-first product direction, deep-space palette with Iris Blue and ice-blue lighting, and original Inter typography. Keep the Luma component language for lightweight reading controls.

## SEO

- Follow the [SEO architecture](docs/project/architecture.md#seo-architecture) for routes, internal links, metadata, feeds and indexing.
- Link directly to canonical page paths with a trailing slash in navigation, templates, components and Markdown. Preserve file extensions, asset paths and in-page anchors.
- Use the configured Astro site for absolute URLs. Keep canonical tags, `og:url`, sitemap entries and RSS article links consistent. Preserve existing RSS GUIDs and giscus thread identity.
- For SEO changes, inspect the production build for broken or noncanonical links, accidental `noindex` directives and sitemap omissions. Keep drafts and the 404 template out of the sitemap. Verify affected live URLs after deployment.

## Project Context

Before architecture, deployment, SEO, or other cross-cutting work, read:

- `docs/project/context.md`
- `docs/project/architecture.md`
- `docs/project/roadmap.md`

Treat these files and the current repository state as the project source of truth.

## Change Discipline

For non-trivial changes:

1. Inspect the relevant current files before proposing edits.
2. State the files that will change.
3. Explain the configuration/data flow end to end.
4. Do not silently overturn an established architecture decision.
5. If a previous decision must change, explicitly label it an **architecture change** and explain the reason and cost.
6. Prefer complete, production-usable implementations over fragmentary patches.
7. Run the project validation commands after implementation.
8. Review the resulting diff before proposing a commit.

## Validation

For normal application or build-system changes, run:

```bash
pnpm lint
pnpm check
pnpm build
```

## Git / GitHub

- Branch names, commit messages, PR titles, and PR descriptions are English-first.
- PR descriptions default to `Summary`, `Changes`, and `Validation`.
- Add extra PR sections only when architecture migration, compatibility, or risk documentation is genuinely needed.
- Do not update README unless explicitly requested.
- Before each commit, stage exact files and inspect:

```bash
git diff --cached --stat
git diff --cached
```
