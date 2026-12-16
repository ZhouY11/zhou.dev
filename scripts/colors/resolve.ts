import { formatHex, parse, rgb, wcagContrast } from 'culori';
import postcss, { type Declaration } from 'postcss';

type RGB = [number, number, number];
type Color = { hex: string; rgb: RGB };

function solidColor(decl: Declaration): Color {
  const value = parse(decl.value);
  if (
    value?.mode !== 'oklch' ||
    (value.alpha ?? 1) !== 1 ||
    ![value.l, value.c, value.h].every(Number.isFinite)
  ) {
    throw decl.error(`${decl.prop} requires an opaque OKLCH color or a simple var(--site-*) alias`);
  }

  // Allow conversion noise at black and white, never silently clip a design color.
  const { r, g, b } = rgb(value);
  if (![r, g, b].every((n) => n >= -1e-7 && n <= 1 + 1e-7)) {
    throw decl.error(`${decl.prop} is outside sRGB. Reduce chroma or adjust lightness.`);
  }
  const hex = formatHex(value);
  const byte = (i: number) => Number.parseInt(hex.slice(i, i + 2), 16);
  return { hex, rgb: [byte(1), byte(3), byte(5)] };
}

export function resolveColors(css: string, from: string) {
  const root = postcss.parse(css, { from });
  const declarations = new Map<string, Declaration>();
  root.walkDecls(/^--site-/, (decl) => {
    const rule = decl.parent;
    if (rule?.type !== 'rule' || rule.selector !== ':root' || rule.parent !== root) {
      throw decl.error(`${decl.prop} must be in a top-level :root in the shared token file`);
    }
    if (declarations.has(decl.prop)) throw decl.error(`Duplicate ${decl.prop}`);
    declarations.set(decl.prop, decl);
  });

  const resolved = new Map<string, Color>();
  function resolve(prop: string, path: string[] = []): Color {
    const cached = resolved.get(prop);
    if (cached) return cached;
    const decl = declarations.get(prop);
    if (!decl) {
      const ref = declarations.get(path.at(-1) ?? '') ?? root;
      throw ref.error(`Missing ${prop}`);
    }
    if (path.includes(prop)) throw decl.error(`Circular alias: ${[...path, prop].join(' -> ')}`);
    const alias = /^var\(\s*(--site-[\w-]+)\s*\)$/.exec(decl.value);
    const color = alias ? resolve(alias[1], [...path, prop]) : solidColor(decl);
    resolved.set(prop, color);
    return color;
  }

  const color = (name: string) => resolve(`--site-${name}`);
  const contrast = (fg: string, bg: string, minimum: number) => {
    const ratio = wcagContrast(color(fg).hex, color(bg).hex);
    if (ratio < minimum) {
      throw declarations
        .get(`--site-${fg}`)!
        .error(`${fg} on ${bg} has contrast ${ratio.toFixed(2)}:1, requires ${minimum}:1`);
    }
  };
  // Check the shared palette. CSS-only materials can remain dynamic.
  const surfaces = ['bg', 'bg-elevated', 'bg-muted'];
  const text = [
    'fg',
    'fg-secondary',
    'fg-muted',
    'fg-subtle',
    'fg-on-glass',
    'brand',
    'brand-text',
    'accent',
    'hero-violet',
    'destructive',
  ];
  for (const bg of surfaces) {
    for (const fg of text) {
      contrast(fg, bg, 4.5);
    }
    contrast('ring', bg, 3);
  }
  contrast('brand-foreground', 'brand', 4.5);
  for (const name of ['fg-inverse', 'highlight', 'shadow']) color(name);

  // Only concrete renderer inputs cross the build boundary.
  return {
    bgRgb: color('bg').rgb,
    bgElevatedRgb: color('bg-elevated').rgb,
    fgRgb: color('fg').rgb,
    fgMutedRgb: color('fg-muted').rgb,
    brandRgb: color('brand').rgb,
    accentRgb: color('accent').rgb,
    brandHex: color('brand').hex,
    accentHex: color('accent').hex,
    fgHex: color('fg').hex,
    fgSubtleHex: color('fg-subtle').hex,
    highlightHex: color('highlight').hex,
  } satisfies typeof import('virtual:site-colors');
}
