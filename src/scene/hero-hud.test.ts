import assert from 'node:assert/strict';
import test from 'node:test';

import { computeHeroHudMetrics, HERO_PHASE_LABELS } from './hero-hud';

test('computeHeroHudMetrics keeps Hero editorial fully visible and interactive at scroll origin', () => {
  const m = computeHeroHudMetrics(0, 'capture');
  assert.equal(m.heroFade, 1);
  assert.equal(m.heroVisible, true);
  assert.equal(m.heroInteractive, true);
  assert.equal(m.transitCaptionOpacity, 0);
  assert.equal(m.transitCue, '');

  const mid = computeHeroHudMetrics(0.0775, 'capture');
  assert.ok(Math.abs(mid.heroFade - 0.5) < 1e-6);
  const early = computeHeroHudMetrics(0.035, 'capture');
  assert.ok(early.heroFade > 0.985);
});

test('computeHeroHudMetrics hides Hero editorial and reveals transit caption during Phases 02-04', () => {
  const m = computeHeroHudMetrics(0.315, 'threshold');
  assert.equal(m.heroFade, 0);
  assert.equal(m.heroVisible, false);
  assert.equal(m.heroInteractive, false);
  assert.ok(m.transitCaptionOpacity > 0.9);
  assert.equal(m.transitCue, '正在迫近临界光子边界。');
});

test('computeHeroHudMetrics cross-fades transit captions cleanly at Phase 02->03 boundary', () => {
  const nearEnd02 = computeHeroHudMetrics(0.258, 'distortion');
  const nearStart03 = computeHeroHudMetrics(0.262, 'threshold');
  assert.equal(nearEnd02.transitCaptionOpacity, 0);
  assert.equal(nearEnd02.transitCue, '');
  assert.equal(nearStart03.transitCaptionOpacity, 0);
  assert.equal(nearStart03.transitCue, '');
});

test('computeHeroHudMetrics clears transit caption upon reaching afterglow', () => {
  const m = computeHeroHudMetrics(0.75, 'afterglow');
  assert.equal(m.transitCaptionOpacity, 0);
  assert.equal(m.transitCue, '');
  assert.equal(HERO_PHASE_LABELS.afterglow, '深空余晖');
});
