import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { resolveColors } from './resolve.ts';

const file = fileURLToPath(new URL('../../src/styles/tokens.css', import.meta.url));
const css = readFileSync(file, 'utf8');

test('site colors meet gamut and contrast requirements with consistent HEX and RGB exports', () => {
  const colors = resolveColors(css, file);
  for (const key of ['brand', 'accent', 'fg'] as const) {
    const bytes = Buffer.from(colors[`${key}Rgb`]);
    assert.equal(colors[`${key}Hex`], '#' + bytes.toString('hex'));
  }
});

function withBrand(value: string) {
  return css.replace(/--site-brand:[^;]*;/, `--site-brand: ${value};`);
}

test('reads static aliases, ignores CSS materials and resolves multiline declarations', () => {
  const fixture =
    withBrand('var(--site-custom)') +
    '\n:root { --site-custom: \n oklch(100% 0 0); --site-tint: color-mix(in srgb, currentColor, transparent); }';
  assert.equal(resolveColors(fixture, file).brandHex, '#ffffff');
});

test('rejects ambiguous definitions and reports the source token', () => {
  assert.throws(
    () => resolveColors(css + ':root { --site-brand: red }', file),
    /Duplicate --site-brand/,
  );
  assert.throws(() => resolveColors(css + '.card { --site-brand: red }', file), /top-level :root/);
  assert.throws(
    () => resolveColors(withBrand('var(--site-missing)'), file),
    /Missing --site-missing/,
  );
  const cycle = withBrand('var(--site-other)') + '\n:root { --site-other: var(--site-brand); }';
  assert.throws(() => resolveColors(cycle, file), /Circular alias/);
});

test('rejects unsupported renderer inputs, out-of-gamut colors and unreadable combinations', () => {
  for (const value of [
    '#abcdef',
    'oklch(none 0 0)',
    'oklch(80% 0 0 / 0.2)',
    'var(--site-brand-soft)',
    'currentColor',
  ]) {
    assert.throws(() => resolveColors(withBrand(value), file), /requires an opaque OKLCH/);
  }
  assert.throws(() => resolveColors(withBrand('oklch(80% 0.4 140)'), file), /outside sRGB/);
  assert.throws(() => resolveColors(withBrand('var(--site-bg)'), file), /brand on bg has contrast/);
});

test('protects small links and glass metadata independently of the display color', () => {
  for (const role of ['brand-text', 'fg-on-glass']) {
    const fixture = css.replace(
      new RegExp(`--site-${role}:[^;]*;`),
      `--site-${role}: var(--site-bg);`,
    );
    assert.throws(() => resolveColors(fixture, file), new RegExp(`${role} on bg has contrast`));
  }
});
