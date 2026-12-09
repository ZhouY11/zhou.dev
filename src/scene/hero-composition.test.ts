import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveHeroComposition } from './hero-composition';

test('resolveHeroComposition classifies desktop benchmark viewports into Composition A with 68%/38% and ~43% core diameter', () => {
  const desktopSizes: Array<[number, number]> = [
    [3840, 2160],
    [3072, 1728],
    [2560, 1440],
    [1920, 1080],
    [1366, 768],
    [3440, 1440],
    [1366, 1024],
    [1194, 834],
  ];

  for (const [w, h] of desktopSizes) {
    const spec = resolveHeroComposition(w, h);
    assert.equal(spec.mode, 'desktop', `Expected desktop for ${w}x${h}`);
    assert.equal(spec.bhCenterX, 0.68);
    assert.equal(spec.bhCenterY, 0.38);
    assert.ok(
      Math.abs(spec.bhCoreDiameterHeightFrac - 0.43) < 0.001,
      `Expected ~43% core height for ${w}x${h}, got ${spec.bhCoreDiameterHeightFrac}`,
    );
    assert.ok(spec.safeMarginVw >= 8 && spec.safeMarginVw <= 12);
    assert.ok(spec.contentWidthVw >= 38 && spec.contentWidthVw <= 44);
  }
});

test('resolveHeroComposition classifies portrait tablet viewports into Composition B', () => {
  const tabletSizes: Array<[number, number]> = [
    [1024, 1366],
    [834, 1194],
    [768, 1024],
  ];

  for (const [w, h] of tabletSizes) {
    const spec = resolveHeroComposition(w, h);
    assert.equal(spec.mode, 'tablet-portrait', `Expected tablet-portrait for ${w}x${h}`);
    assert.equal(spec.bhCenterX, 0.56);
    assert.equal(spec.bhCenterY, 0.3);
    assert.ok(Math.abs(spec.bhCoreDiameterPx - Math.min(0.56 * w, 0.36 * h)) < 0.01);
  }
});

test('resolveHeroComposition classifies mobile portrait viewports into Composition C', () => {
  const mobileSizes: Array<[number, number]> = [
    [430, 932],
    [390, 844],
    [360, 640],
    [320, 568],
  ];

  for (const [w, h] of mobileSizes) {
    const spec = resolveHeroComposition(w, h);
    assert.equal(spec.mode, 'mobile-portrait', `Expected mobile-portrait for ${w}x${h}`);
    assert.equal(spec.bhCenterX, 0.54);
    assert.equal(spec.bhCenterY, 0.27);
    assert.ok(Math.abs(spec.bhCoreDiameterPx - Math.min(0.65 * w, 0.3 * h)) < 0.01);
  }
});

test('resolveHeroComposition classifies compressed and landscape short viewports into Composition D', () => {
  const laptopShort = resolveHeroComposition(1366, 625);
  assert.equal(laptopShort.mode, 'short-viewport');
  assert.ok(
    laptopShort.bhCoreDiameterHeightFrac >= 0.4 && laptopShort.bhCoreDiameterHeightFrac <= 0.42,
  );

  const phoneLandscape = resolveHeroComposition(844, 390);
  assert.equal(phoneLandscape.mode, 'short-viewport');
  assert.ok(phoneLandscape.bhCenterX >= 0.68);
  assert.ok(phoneLandscape.bhCoreDiameterPx <= 0.24 * 844 + 0.01);
});
