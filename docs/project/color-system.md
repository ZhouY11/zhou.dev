# Zhou.dev color system

The site uses one fixed dark palette. Edit shared colors in [tokens.css](../../src/styles/tokens.css). The [architecture decision](./architecture.md#architecture-change--css-first-colors-2026-12-16) explains the browser and build paths.

## Choosing a role

Use the `--site-` prefix in CSS. In templates, prefer the semantic Tailwind utilities exposed by [global.css](../../src/styles/global.css).

| Role           | Tokens                                           | Intended use                                                                |
| -------------- | ------------------------------------------------ | --------------------------------------------------------------------------- |
| Surfaces       | `bg`, `bg-elevated`, `bg-muted`                  | Page, raised surfaces and inset or selected regions                         |
| Reading        | `fg`, `fg-secondary`, `fg-muted`, `fg-subtle`    | Primary copy, descriptions, summaries and metadata on solid surfaces        |
| Glass metadata | `fg-on-glass`                                    | Brighter neutral for small tags and dates over translucent surfaces         |
| Inverse text   | `fg-inverse`, `brand-foreground`                 | Dark ink on bright fills. Pair `brand-foreground` with `brand`              |
| Brand          | `brand`, `brand-text`, `brand-soft`              | Iris Blue display emphasis and fills, lighter iris ink and translucent tint |
| Lighting       | `accent`                                         | Ice-blue highlights, trails and ambient light                               |
| Controls       | `ring`, `input`                                  | Keyboard focus and field edges                                              |
| Materials      | `border`, `border-strong`, `highlight`, `shadow` | Dividers, rim light and shadows                                             |
| Feedback       | `destructive`                                    | Destructive actions and errors, accompanied by a label or icon              |

For a raised reading panel, use `bg-bg-elevated text-fg`, `text-fg-secondary` for the description and `text-fg-subtle` for the date. Reserve brand emphasis for the action. Keep hover, focus and selection distinguishable by shape, outline or another visible cue. Retain the accessible state on the control.

## Iris Blue

Only the last line of the homepage title uses a gradient. In `cosmic.css`, fit it to the text width and blend `accent` through `brand` to `hero-violet`. Keep `text-brand` as the fallback for print, forced colors and browsers without text clipping.

Pair solid `bg-brand` with `text-brand-foreground` for selected controls. Use `text-brand-text` for small actions and icons over glass. The prose adapter uses the same lighter ink for links. Keep their underline. The keyboard ring follows this ink through `--site-ring`.

Use `text-fg-on-glass` for article dates, tags and project stacks over the animated backdrop. Verify the first article over the bright part of the scene at 1920×1080, including hover and keyboard focus. On reading pages, leave the broad background glow to `accent` so the selected state stands out.

Canvas and OG colors follow the build automatically. Browser icons in `public/` are static artwork. When changing the palette, refresh the SVG color stops and export the 32px PNG, 16px and 32px ICO, and the 180px opaque Apple touch icon with a full-bleed background.

## Authoring in CSS

- Declare a solid color once under the top-level `:root` in `tokens.css`. Use opaque `oklch(L C H)` with explicit numeric channels, including zero hue for neutrals. Keep shared solids inside sRGB so image and effect exports can represent them. When tuning a saturated color, check gamut before rounding the components.
- Use a simple `var(--site-…)` reference when two roles should track each other. Split them only when their design requirements diverge. Keep one-off component variables in the component.
- Use CSS for local opacity, blur, gradient stops and geometry. The existing glass tints mix a color with transparency in sRGB. For a two-color gradient, preview OKLab for perceptual interpolation or OKLCH when the hue path matters. Check the result over both bright and dark parts of the scene.
- Tailwind's `@theme inline` maps utilities directly to site variables. Keep the default color namespace cleared. shadcn/ui and typography variables adapt the same roles. Add mappings only for consumers that need them.

## Choosing a renderer input

Choose by the prop's final destination. One component can take both CSS and concrete color values.

| Destination                                             | Input                                                                     | Examples                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------- |
| DOM, SVG, CSS-backed effect props                       | Semantic utility, `currentColor` or `var(--site-…)`                       | SpotlightCard, StarBorder surface, GooeyNav active text         |
| Effect props parsed in JavaScript or an isolated canvas | Named HEX export from `virtual:site-colors`                               | GooeyNav colors, StarBorder trail, SpecularButton line and base |
| ElectricLogo Canvas                                     | HEX for solid strokes, RGB bytes plus local animation alpha for gradients | `brandHex`, `brandRgb`                                          |
| Build-time OG images                                    | RGB byte tuples                                                           | `bgRgb`, `fgRgb`, `brandRgb`                                    |

Keep React Bits registry sources intact. Check the prop parser on upgrades. For example, GooeyNav accepts only a subset of CSS color strings. Pass concrete colors to the effect while allowing CSS to style the text.

```tsx
import { accentHex, brandHex } from 'virtual:site-colors';

const effectColors = {
  color: brandHex,
  colors: [brandHex, accentHex],
  activeTextColor: 'var(--site-brand-foreground)',
};
```

The black-hole scene owns its lighting, exposure, tone mapping and artistic colors. Keep DOM overlays and fallbacks on site tokens. For new shader inputs, specify whether the shader expects sRGB or linear-light values. Dividing bytes by 255 only changes their range.

## Build and validation

The [resolver](../../scripts/colors/resolve.ts) reads declarations with PostCSS. It follows direct aliases for required static roles, checks the sRGB gamut with a small floating-point tolerance and converts through Culori. HEX and RGB share one 8-bit quantization. The [Vite plugin](../../scripts/colors/vite-plugin.ts) serves named constants in memory for the client and server. Saving the source stylesheet refreshes both environments.

The static path does not evaluate the CSS cascade, scoped overrides, fallback expressions, `currentColor`, or `color-mix()`. Keep these in CSS. If a dynamic renderer depends on a local override, resolve it from the affected element when the input changes. Do not read computed styles inside an animation loop.

1. Reuse an existing role where possible. Add a new solid to the appropriate validation group in the resolver when introducing a shared role. For a renderer export, update the resolver result and [module declaration](../../src/types/site-colors.d.ts) together. Both are type-checked.
2. Run `pnpm colors:check` for the palette, aliases, conversion and failure cases. Missing or ambiguous static values, cycles, out-of-gamut colors and insufficient contrast fail validation. For the three solid backgrounds, the project checks reading and emphasis colors at 4.5:1 and the focus ring at 3:1. Brand foreground on brand also requires 4.5:1.
3. Check actual composited backgrounds, necessary field edges, selected states, keyboard focus and reduced motion in the browser. Decorative dividers do not guarantee control visibility. Check glass without blur and effects without WebGL.
4. Run `pnpm lint`, `pnpm check` and `pnpm build`. Inspect the homepage, a reading page and generated OG images. For bridge changes, verify a temporary color edit refreshes CSS, effects and the OG route in development. Check that client bundles exclude build tools.
